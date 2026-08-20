import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, randomBytes } from "node:crypto";
import type { AuthenticatedUser } from "../auth/auth.types";
import { AuditService } from "../common/audit.service";
import { PrismaService } from "../common/prisma.service";
import { SellerContextService } from "../common/seller-context.service";
import { ConnectorError } from "./connectors/connector.error";
import { ConnectorRegistryService } from "./connector-registry.service";
import { CredentialVaultService } from "./credential-vault.service";

@Injectable()
export class ConnectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: SellerContextService,
    private readonly config: ConfigService,
    private readonly vault: CredentialVaultService,
    private readonly connectors: ConnectorRegistryService,
    private readonly audit: AuditService
  ) {}

  listMarketplaces() {
    return this.prisma.marketplace.findMany({
      where: { code: { in: ["FLIPKART", "MEESHO"] } },
      orderBy: { displayName: "asc" }
    });
  }

  async list(user: AuthenticatedUser) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    return this.prisma.marketplaceConnection.findMany({
      where: { sellerProfileId, marketplace: { code: { in: ["FLIPKART", "MEESHO"] } } },
      include: { marketplace: true, syncStates: true },
      orderBy: { createdAt: "asc" }
    });
  }

  async startFlipkartAuthorization(user: AuthenticatedUser) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const clientId = this.config.get<string>("FLIPKART_OAUTH_CLIENT_ID");
    const redirectUri = this.config.get<string>("FLIPKART_OAUTH_REDIRECT_URI");
    if (!clientId || !redirectUri) throw new ServiceUnavailableException("Flipkart OAuth is not configured");
    const state = randomBytes(32).toString("base64url");
    await this.prisma.oAuthState.create({
      data: { sellerProfileId, provider: "FLIPKART", tokenHash: this.hash(state), redirectTo: "/settings/connections", expiresAt: new Date(Date.now() + 10 * 60 * 1000) }
    });
    const authorizeUrl = new URL("https://api.flipkart.net/oauth-service/oauth/authorize");
    authorizeUrl.searchParams.set("client_id", clientId);
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set("scope", "Seller_Api");
    return { authorizeUrl: authorizeUrl.toString(), expiresInSeconds: 600 };
  }

  async completeFlipkartAuthorization(input: { state: string; code: string }) {
    const state = await this.prisma.oAuthState.findUnique({ where: { tokenHash: this.hash(input.state) } });
    if (!state || state.provider !== "FLIPKART" || state.consumedAt || state.expiresAt <= new Date()) {
      throw new BadRequestException("Flipkart authorization state is invalid or expired");
    }
    const token = await this.exchangeFlipkartCode(input.code, input.state);
    const marketplace = await this.prisma.marketplace.findUniqueOrThrow({ where: { code: "FLIPKART" } });
    const externalSellerId = "oauth";
    const connection = await this.prisma.$transaction(async (transaction) => {
      const claimed = await transaction.oAuthState.updateMany({ where: { id: state.id, consumedAt: null, expiresAt: { gt: new Date() } }, data: { consumedAt: new Date() } });
      if (claimed.count !== 1) throw new BadRequestException("Flipkart authorization state was already used");
      const saved = await transaction.marketplaceConnection.upsert({
        where: { sellerProfileId_marketplaceId_externalSellerId: { sellerProfileId: state.sellerProfileId, marketplaceId: marketplace.id, externalSellerId } },
        update: { status: "CONNECTED", lastErrorCode: null, lastErrorMessage: null },
        create: { sellerProfileId: state.sellerProfileId, marketplaceId: marketplace.id, externalSellerId, displayName: "Flipkart seller account", status: "CONNECTED", capabilities: marketplace.capabilities }
      });
      const encrypted = this.vault.encrypt({
        accessToken: token.accessToken,
        accessTokenExpiresAt: new Date(Date.now() + token.expiresIn * 1_000).toISOString(),
        ...(token.refreshToken ? { refreshToken: token.refreshToken } : {})
      }, saved.id);
      await transaction.marketplaceCredential.upsert({ where: { connectionId: saved.id }, update: encrypted, create: { connectionId: saved.id, ...encrypted } });
      return saved;
    });
    await this.audit.record({ sellerProfileId: state.sellerProfileId, action: "connection.flipkart_authorized", entityType: "MarketplaceConnection", entityId: connection.id });
    return `${this.webOrigin()}${state.redirectTo}?connected=flipkart`;
  }

  async connectMeesho(user: AuthenticatedUser, input: { sellerId: string; accessToken: string }) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const credentials = { sellerId: input.sellerId, accessToken: input.accessToken };
    await this.connectors.get("MEESHO").validateConnection(credentials);
    const marketplace = await this.prisma.marketplace.findUniqueOrThrow({ where: { code: "MEESHO" } });
    const connection = await this.prisma.$transaction(async (transaction) => {
      const saved = await transaction.marketplaceConnection.upsert({
        where: { sellerProfileId_marketplaceId_externalSellerId: { sellerProfileId, marketplaceId: marketplace.id, externalSellerId: input.sellerId } },
        update: { displayName: `Meesho · ${input.sellerId}`, status: "CONNECTED", capabilities: marketplace.capabilities, lastErrorCode: null, lastErrorMessage: null },
        create: { sellerProfileId, marketplaceId: marketplace.id, externalSellerId: input.sellerId, displayName: `Meesho · ${input.sellerId}`, status: "CONNECTED", capabilities: marketplace.capabilities }
      });
      const encrypted = this.vault.encrypt(credentials, saved.id);
      await transaction.marketplaceCredential.upsert({ where: { connectionId: saved.id }, update: encrypted, create: { connectionId: saved.id, ...encrypted } });
      return saved;
    });
    await this.audit.record({ sellerProfileId, userId: user.localUserId, action: "connection.meesho_authorized", entityType: "MarketplaceConnection", entityId: connection.id });
    return connection;
  }

  async healthCheck(user: AuthenticatedUser, id: string) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const connection = await this.ownedConnection(sellerProfileId, id, true);
    if (!connection.credential) throw new BadRequestException("This connection does not use API credentials");
    const credentials = this.vault.decrypt(connection.credential, connection.id);
    try {
      const health = await this.connectors.get(connection.marketplace.code).validateConnection(credentials);
      await this.prisma.marketplaceConnection.update({ where: { id }, data: { status: health.status, lastHealthCheckAt: new Date(), lastErrorCode: null, lastErrorMessage: null } });
      return health;
    } catch (error) {
      const code = error instanceof ConnectorError ? error.code : "UNAVAILABLE";
      const status = code === "AUTHORIZATION" ? "REAUTH_REQUIRED" : "SYNC_FAILED";
      await this.prisma.marketplaceConnection.update({ where: { id }, data: { status, lastHealthCheckAt: new Date(), lastErrorCode: code, lastErrorMessage: "Connection health check failed" } });
      return { status };
    }
  }

  async disconnect(user: AuthenticatedUser, id: string) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    await this.ownedConnection(sellerProfileId, id);
    await this.prisma.$transaction([
      this.prisma.marketplaceCredential.deleteMany({ where: { connectionId: id } }),
      this.prisma.marketplaceConnection.update({ where: { id }, data: { status: "DISCONNECTED", lastErrorCode: null, lastErrorMessage: null } })
    ]);
    await this.audit.record({ sellerProfileId, userId: user.localUserId, action: "connection.disconnected", entityType: "MarketplaceConnection", entityId: id });
    return { disconnected: true };
  }

  private async ownedConnection(sellerProfileId: string, id: string, credential = false) {
    const connection = await this.prisma.marketplaceConnection.findFirst({
      where: { id, sellerProfileId },
      include: { marketplace: true, credential }
    });
    if (!connection) throw new NotFoundException("Marketplace connection not found");
    return connection;
  }

  private async exchangeFlipkartCode(code: string, state: string) {
    const clientId = this.config.get<string>("FLIPKART_OAUTH_CLIENT_ID");
    const clientSecret = this.config.get<string>("FLIPKART_OAUTH_CLIENT_SECRET");
    const redirectUri = this.config.get<string>("FLIPKART_OAUTH_REDIRECT_URI");
    if (!clientId || !clientSecret || !redirectUri) throw new ServiceUnavailableException("Flipkart OAuth is not configured");
    const url = new URL("https://api.flipkart.net/oauth-service/oauth/token");
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("grant_type", "authorization_code");
    url.searchParams.set("state", state);
    url.searchParams.set("code", code);
    const response = await fetch(url, {
      headers: { authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}` },
      signal: AbortSignal.timeout(15_000)
    });
    if (!response.ok) throw new BadRequestException("Flipkart did not accept the authorization code");
    const data = await response.json() as { access_token?: string; refresh_token?: string; expires_in?: number };
    if (!data.access_token || !data.expires_in) throw new BadRequestException("Flipkart authorization response was incomplete");
    return { accessToken: data.access_token, refreshToken: data.refresh_token, expiresIn: data.expires_in };
  }

  private hash(value: string) { return createHash("sha256").update(value).digest("hex"); }
  private webOrigin() { return (this.config.get<string>("APP_URL") || this.config.get<string>("WEB_ORIGIN") || "http://localhost:3000").split(",")[0]!.replace(/\/$/, ""); }
}

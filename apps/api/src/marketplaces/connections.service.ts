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
    return this.prisma.marketplace.findMany({ orderBy: { displayName: "asc" } });
  }

  async list(user: AuthenticatedUser) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    return this.prisma.marketplaceConnection.findMany({
      where: { sellerProfileId },
      include: { marketplace: true, syncStates: true },
      orderBy: { createdAt: "asc" }
    });
  }

  async createImportSource(user: AuthenticatedUser, code: "MEESHO" | "CSV", displayName: string) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const marketplace = await this.prisma.marketplace.findUniqueOrThrow({ where: { code } });
    const connection = await this.prisma.marketplaceConnection.upsert({
      where: { sellerProfileId_marketplaceId_externalSellerId: { sellerProfileId, marketplaceId: marketplace.id, externalSellerId: `import:${code}` } },
      update: { displayName, status: "CONNECTED" },
      create: { sellerProfileId, marketplaceId: marketplace.id, externalSellerId: `import:${code}`, displayName, status: "CONNECTED", capabilities: marketplace.capabilities }
    });
    await this.audit.record({ sellerProfileId, userId: user.localUserId, action: "connection.import_source_created", entityType: "MarketplaceConnection", entityId: connection.id });
    return connection;
  }

  async startAmazonAuthorization(user: AuthenticatedUser) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const applicationId = this.config.get<string>("AMAZON_OAUTH_APPLICATION_ID");
    const redirectUri = this.config.get<string>("AMAZON_OAUTH_REDIRECT_URI");
    if (!applicationId || !redirectUri) throw new ServiceUnavailableException("Amazon OAuth is not configured");
    const state = randomBytes(32).toString("base64url");
    await this.prisma.oAuthState.create({
      data: { sellerProfileId, provider: "AMAZON", tokenHash: this.hash(state), redirectTo: "/settings/connections", expiresAt: new Date(Date.now() + 10 * 60 * 1000) }
    });
    const authorizeUrl = new URL("https://sellercentral.amazon.in/apps/authorize/consent");
    authorizeUrl.searchParams.set("application_id", applicationId);
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    return { authorizeUrl: authorizeUrl.toString(), expiresInSeconds: 600 };
  }

  async completeAmazonAuthorization(input: { state: string; code: string; externalSellerId: string }) {
    const state = await this.prisma.oAuthState.findUnique({ where: { tokenHash: this.hash(input.state) } });
    if (!state || state.provider !== "AMAZON" || state.consumedAt || state.expiresAt <= new Date()) {
      throw new BadRequestException("Amazon authorization state is invalid or expired");
    }
    const token = await this.exchangeAmazonCode(input.code);
    const marketplace = await this.prisma.marketplace.findUniqueOrThrow({ where: { code: "AMAZON" } });
    const connection = await this.prisma.$transaction(async (transaction) => {
      const claimed = await transaction.oAuthState.updateMany({ where: { id: state.id, consumedAt: null, expiresAt: { gt: new Date() } }, data: { consumedAt: new Date() } });
      if (claimed.count !== 1) throw new BadRequestException("Amazon authorization state was already used");
      const saved = await transaction.marketplaceConnection.upsert({
        where: { sellerProfileId_marketplaceId_externalSellerId: { sellerProfileId: state.sellerProfileId, marketplaceId: marketplace.id, externalSellerId: input.externalSellerId } },
        update: { status: "CONNECTED", lastErrorCode: null, lastErrorMessage: null },
        create: { sellerProfileId: state.sellerProfileId, marketplaceId: marketplace.id, externalSellerId: input.externalSellerId, displayName: `Amazon India · ${input.externalSellerId}`, status: "CONNECTED", capabilities: marketplace.capabilities }
      });
      const encrypted = this.vault.encrypt({ refreshToken: token.refreshToken, marketplaceId: "A21TJRUUN4KGV", externalSellerId: input.externalSellerId }, saved.id);
      await transaction.marketplaceCredential.upsert({ where: { connectionId: saved.id }, update: encrypted, create: { connectionId: saved.id, ...encrypted } });
      return saved;
    });
    await this.audit.record({ sellerProfileId: state.sellerProfileId, action: "connection.amazon_authorized", entityType: "MarketplaceConnection", entityId: connection.id });
    return `${this.webOrigin()}${state.redirectTo}?connected=amazon`;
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

  private async exchangeAmazonCode(code: string) {
    const clientId = this.config.get<string>("AMAZON_LWA_CLIENT_ID");
    const clientSecret = this.config.get<string>("AMAZON_LWA_CLIENT_SECRET");
    if (!clientId || !clientSecret) throw new ServiceUnavailableException("Amazon OAuth is not configured");
    const response = await fetch("https://api.amazon.com/auth/o2/token", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: clientId, client_secret: clientSecret }),
      signal: AbortSignal.timeout(15_000)
    });
    if (!response.ok) throw new BadRequestException("Amazon did not accept the authorization code");
    const data = await response.json() as { refresh_token?: string };
    if (!data.refresh_token) throw new BadRequestException("Amazon authorization response was incomplete");
    return { refreshToken: data.refresh_token };
  }

  private hash(value: string) { return createHash("sha256").update(value).digest("hex"); }
  private webOrigin() { return (this.config.get<string>("APP_URL") || this.config.get<string>("WEB_ORIGIN") || "http://localhost:3000").split(",")[0]!.replace(/\/$/, ""); }
}

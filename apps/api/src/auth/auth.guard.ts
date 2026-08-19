import {
  CanActivate,
  ExecutionContext,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Reflector } from "@nestjs/core";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import type { AuthenticatedRequest, AuthenticatedUser } from "./auth.types";
import { IS_PUBLIC_KEY } from "./public.decorator";

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly issuer: string;
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;

  constructor(private readonly config: ConfigService, private readonly reflector: Reflector) {
    const supabaseUrl = this.config.get<string>("SUPABASE_URL");
    if (!supabaseUrl) throw new InternalServerErrorException("Supabase token verification is not configured");
    this.issuer = `${supabaseUrl.replace(/\/$/, "")}/auth/v1`;
    this.jwks = createRemoteJWKSet(new URL(`${this.issuer}/.well-known/jwks.json`));
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()])) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization ?? "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : null;
    if (!token) throw new UnauthorizedException("Missing bearer token");

    try {
      request.user = this.toAuthenticatedUser(await this.verify(token));
      Object.defineProperty(request, "accessToken", {
        configurable: false,
        enumerable: false,
        value: token,
        writable: false
      });
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException("Invalid or expired bearer token");
    }
  }

  private async verify(token: string): Promise<JWTPayload> {
    try {
      return (await jwtVerify(token, this.jwks, {
        algorithms: ["ES256", "RS256"],
        issuer: this.issuer,
        audience: "authenticated"
      })).payload;
    } catch (jwksError) {
      const legacySecret = this.config.get<string>("SUPABASE_JWT_SECRET");
      if (!legacySecret) throw jwksError;
      return (await jwtVerify(token, new TextEncoder().encode(legacySecret), {
        algorithms: ["HS256"],
        issuer: this.issuer,
        audience: "authenticated"
      })).payload;
    }
  }

  private toAuthenticatedUser(payload: JWTPayload): AuthenticatedUser {
    const sub = typeof payload.sub === "string" ? payload.sub : null;
    const email = typeof payload.email === "string" ? payload.email : null;
    const role = typeof payload.role === "string" ? payload.role : null;
    if (!sub || !email || role !== "authenticated") {
      throw new UnauthorizedException("Token is missing required identity claims");
    }

    const emailConfirmedAt = typeof payload.email_confirmed_at === "string" ? new Date(payload.email_confirmed_at) : undefined;
    return {
      supabaseUserId: sub,
      email,
      emailVerifiedAt: emailConfirmedAt && !Number.isNaN(emailConfirmedAt.valueOf()) ? emailConfirmedAt : undefined,
      assuranceLevel: payload.aal === "aal2" ? "aal2" : "aal1"
    };
  }
}

import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { AuthenticatedRequest } from "./auth.types";
import { REQUIRES_AAL2_KEY } from "./aal2.decorator";
import { MfaPolicyService } from "./mfa-policy.service";

@Injectable()
export class Aal2Guard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly mfaPolicy: MfaPolicyService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<boolean>(REQUIRES_AAL2_KEY, [context.getHandler(), context.getClass()]);
    if (!required) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (request.user?.assuranceLevel === "aal2") return true;
    if (!request.accessToken) throw new UnauthorizedException("Authenticated session is unavailable");

    const nextLevel = await this.mfaPolicy.getNextLevel(request.accessToken);
    if (nextLevel === "aal2") {
      throw new ForbiddenException("Two-factor authentication is required for this action");
    }
    return true;
  }
}

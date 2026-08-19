import { CanActivate, ExecutionContext, Injectable, PreconditionFailedException, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { AuthenticatedRequest } from "./auth.types";
import { IS_PUBLIC_KEY } from "./public.decorator";
import { ALLOW_INCOMPLETE_PROFILE_KEY } from "./profile-completion.decorator";

@Injectable()
export class ProfileCompletionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;
    if (this.reflector.getAllAndOverride<boolean>(ALLOW_INCOMPLETE_PROFILE_KEY, targets)) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) throw new UnauthorizedException();
    if (!request.user.sellerProfileId) {
      throw new PreconditionFailedException({
        code: "profile_incomplete",
        message: "Complete your seller profile before using this feature"
      });
    }
    return true;
  }
}

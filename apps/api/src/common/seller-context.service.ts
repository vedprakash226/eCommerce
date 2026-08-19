import { Injectable, PreconditionFailedException, UnauthorizedException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";

@Injectable()
export class SellerContextService {
  requireUserId(user: AuthenticatedUser): string {
    if (!user.localUserId) throw new UnauthorizedException("Local user context is unavailable");
    return user.localUserId;
  }

  requireSellerProfileId(user: AuthenticatedUser): string {
    if (!user.sellerProfileId) throw new PreconditionFailedException("Complete your seller profile before using this feature");
    return user.sellerProfileId;
  }
}

import { Injectable } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";
import type { AuthenticatedRequest } from "../auth/auth.types";

@Injectable()
export class AuthenticatedThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(request: AuthenticatedRequest): Promise<string> {
    return request.user?.supabaseUserId
      ? `user:${request.user.supabaseUserId}`
      : `ip:${request.ip ?? request.socket?.remoteAddress ?? "unknown"}`;
  }
}

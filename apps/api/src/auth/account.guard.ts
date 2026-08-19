import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { AuthenticatedRequest } from "./auth.types";
import { IS_PUBLIC_KEY } from "./public.decorator";
import { PrismaService } from "../common/prisma.service";

@Injectable()
export class AccountGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService, private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()])) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) throw new UnauthorizedException();

    let user = await this.prisma.user.findUnique({
      where: { supabaseUserId: request.user.supabaseUserId },
      include: { sellerProfile: { select: { id: true } } }
    });
    if (!user) {
      await this.prisma.user.createMany({
        data: [{
          supabaseUserId: request.user.supabaseUserId,
          email: request.user.email,
          emailVerifiedAt: request.user.emailVerifiedAt,
          lastLoginAt: new Date()
        }],
        skipDuplicates: true
      });
      user = await this.prisma.user.findUnique({
        where: { supabaseUserId: request.user.supabaseUserId },
        include: { sellerProfile: { select: { id: true } } }
      });
      if (!user) throw new ForbiddenException("This account could not be provisioned");
    }
    if (user.email !== request.user.email || (!user.emailVerifiedAt && request.user.emailVerifiedAt)) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          email: request.user.email,
          ...(request.user.emailVerifiedAt ? { emailVerifiedAt: request.user.emailVerifiedAt } : {})
        },
        include: { sellerProfile: { select: { id: true } } }
      });
    }
    if (user.status === "DISABLED") throw new ForbiddenException("This account is disabled");
    request.user.localUserId = user.id;
    request.user.sellerProfileId = user.sellerProfile?.id;
    return true;
  }
}

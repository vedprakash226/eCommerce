import { CanActivate, ExecutionContext, HttpException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { PrismaService } from "../common/prisma.service";
import { REQUIRES_SUBSCRIPTION_KEY } from "./subscription.decorator";

@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService, private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<boolean>(REQUIRES_SUBSCRIPTION_KEY, [context.getHandler(), context.getClass()]);
    if (!required) return true;
    const sellerProfileId = context.switchToHttp().getRequest<AuthenticatedRequest>().user?.sellerProfileId;
    if (!sellerProfileId) throw new HttpException("Complete your seller profile", 412);
    const subscription = await this.prisma.subscription.findUnique({ where: { sellerProfileId } });
    if (!subscription) throw new HttpException("Subscription is unavailable", 402);
    if (subscription.status === "TRIALING" && subscription.trialEndsAt && subscription.trialEndsAt <= new Date()) {
      await this.prisma.subscription.update({ where: { id: subscription.id }, data: { status: "EXPIRED" } });
      throw new HttpException("Your free trial has expired", 402);
    }
    const activeGraceBoundary = new Date(Date.now() - 24 * 60 * 60 * 1000);
    if (subscription.status === "ACTIVE" && (!subscription.currentPeriodEnd || subscription.currentPeriodEnd <= activeGraceBoundary)) {
      throw new HttpException("Subscription renewal could not be confirmed", 402);
    }
    if (!["TRIALING", "ACTIVE"].includes(subscription.status)) throw new HttpException("An active subscription is required", 402);
    return true;
  }
}

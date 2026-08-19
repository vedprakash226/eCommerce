import { Injectable } from "@nestjs/common";
import { notificationPreferencesSchema, sellerProfileSchema, type SellerProfileInput } from "@ecommerce/shared";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PrismaService } from "../common/prisma.service";
import { SellerContextService } from "../common/seller-context.service";

@Injectable()
export class ProfileService {
  constructor(private readonly prisma: PrismaService, private readonly context: SellerContextService) {}

  async getProfile(authUser: AuthenticatedUser) {
    const userId = this.context.requireUserId(authUser);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const profile = await this.prisma.sellerProfile.findUnique({ where: { userId } });
    return {
      user: {
        id: user.id,
        email: user.email,
        status: user.status,
        emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
        createdAt: user.createdAt.toISOString()
      },
      profile: profile ? this.profileDto(profile, user.email) : null
    };
  }

  async upsertProfile(authUser: AuthenticatedUser, input: SellerProfileInput) {
    const parsed = sellerProfileSchema.parse(input);
    const userId = this.context.requireUserId(authUser);
    const profile = await this.prisma.$transaction(async (transaction) => {
      const saved = await transaction.sellerProfile.upsert({
        where: { userId },
        update: { fullName: parsed.fullName, businessName: parsed.businessName, phoneNumber: parsed.phoneNumber || null },
        create: { userId, fullName: parsed.fullName, businessName: parsed.businessName, phoneNumber: parsed.phoneNumber || null }
      });
      await transaction.subscription.upsert({
        where: { sellerProfileId: saved.id },
        update: {},
        create: {
          sellerProfileId: saved.id,
          plan: "TRIAL",
          status: "TRIALING",
          trialEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        }
      });
      return saved;
    });
    authUser.sellerProfileId = profile.id;
    return this.profileDto(profile, authUser.email);
  }

  async getNotificationPreferences(authUser: AuthenticatedUser) {
    const id = this.context.requireSellerProfileId(authUser);
    return this.prisma.sellerProfile.findUniqueOrThrow({
      where: { id },
      select: { notifySyncFailures: true, notifySettlementMismatch: true, notifyImportFailures: true }
    });
  }

  async updateNotificationPreferences(authUser: AuthenticatedUser, input: unknown) {
    const data = notificationPreferencesSchema.parse(input);
    return this.prisma.sellerProfile.update({
      where: { id: this.context.requireSellerProfileId(authUser) },
      data,
      select: { notifySyncFailures: true, notifySettlementMismatch: true, notifyImportFailures: true }
    });
  }

  private profileDto(profile: { id: string; userId: string; fullName: string; businessName: string; phoneNumber: string | null; timezone: string; currency: string; createdAt: Date; updatedAt: Date }, email: string) {
    return { ...profile, email, createdAt: profile.createdAt.toISOString(), updatedAt: profile.updatedAt.toISOString() };
  }
}

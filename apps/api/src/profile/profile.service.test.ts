import { describe, expect, it, vi } from "vitest";
import { ProfileService } from "./profile.service";

const authUser = {
  supabaseUserId: "supabase-user-1",
  email: "seller@example.com",
  emailVerifiedAt: new Date("2026-08-19T00:00:00.000Z"),
  assuranceLevel: "aal2" as const,
  localUserId: "user-1"
};

describe("ProfileService", () => {
  it("creates or updates one seller profile per authenticated user", async () => {
    const now = new Date("2026-08-19T01:00:00.000Z");
    const prisma = {
      sellerProfile: {
        upsert: vi.fn().mockResolvedValue({
          id: "profile-1",
          userId: "user-1",
          fullName: "Ved Prakash",
          businessName: "North Star Store",
          phoneNumber: "+919876543210",
          createdAt: now,
          updatedAt: now
        })
      },
      subscription: {
        upsert: vi.fn().mockResolvedValue({ id: "subscription-1" })
      },
      $transaction: vi.fn(async (callback: (transaction: unknown) => unknown) => callback(prisma))
    };

    const context = { requireUserId: vi.fn().mockReturnValue("user-1") };
    const service = new ProfileService(prisma as never, context as never);
    const profile = await service.upsertProfile(authUser, {
      fullName: "Ved Prakash",
      businessName: "North Star Store",
      phoneNumber: "+919876543210"
    });

    expect(profile.userId).toBe("user-1");
    expect(profile.businessName).toBe("North Star Store");
    expect(prisma.sellerProfile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: "user-1"
        }
      })
    );
  });
});

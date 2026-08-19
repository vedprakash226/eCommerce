import type { Request } from "express";

export type AuthenticatedUser = {
  supabaseUserId: string;
  email: string;
  emailVerifiedAt?: Date;
  assuranceLevel: "aal1" | "aal2";
  localUserId?: string;
  sellerProfileId?: string;
};

export type AuthenticatedRequest = Request & {
  user?: AuthenticatedUser;
  accessToken?: string;
  requestId?: string;
};

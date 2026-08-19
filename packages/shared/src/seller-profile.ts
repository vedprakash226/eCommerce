import { z } from "zod";

export const sellerProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
  businessName: z.string().trim().min(2, "Business name must be at least 2 characters").max(160),
  phoneNumber: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{10,15}$/, "Enter a valid phone number")
    .optional()
    .or(z.literal(""))
});

export type SellerProfileInput = z.infer<typeof sellerProfileSchema>;

export type SellerProfileDto = {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  businessName: string;
  phoneNumber: string | null;
  createdAt: string;
  updatedAt: string;
};

export const passwordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters")
  .max(128)
  .regex(/[A-Za-z]/, "Password must contain a letter")
  .regex(/[0-9]/, "Password must contain a number");

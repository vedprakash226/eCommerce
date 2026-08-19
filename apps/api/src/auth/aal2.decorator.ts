import { SetMetadata } from "@nestjs/common";

export const REQUIRES_AAL2_KEY = "requiresAal2";
export const RequireAal2 = () => SetMetadata(REQUIRES_AAL2_KEY, true);

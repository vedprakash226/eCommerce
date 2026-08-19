import { Body, Controller, Get, Put } from "@nestjs/common";
import { sellerProfileSchema, type SellerProfileInput } from "@ecommerce/shared";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { parseRequestBody } from "../common/parse-request";
import { AllowIncompleteProfile } from "../auth/profile-completion.decorator";
import { ProfileService } from "./profile.service";

@Controller("profile")
export class ProfileController {
  constructor(private readonly profiles: ProfileService) {}

  @Get()
  @AllowIncompleteProfile()
  getProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.profiles.getProfile(user);
  }

  @Put()
  @AllowIncompleteProfile()
  updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() body: SellerProfileInput) {
    return this.profiles.upsertProfile(user, parseRequestBody(sellerProfileSchema, body));
  }

  @Get("notification-preferences")
  getNotificationPreferences(@CurrentUser() user: AuthenticatedUser) {
    return this.profiles.getNotificationPreferences(user);
  }

  @Put("notification-preferences")
  updateNotificationPreferences(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) {
    return this.profiles.updateNotificationPreferences(user, body);
  }
}

import { BadRequestException, Body, Controller, Get, Headers, Post, RawBodyRequest, Req } from "@nestjs/common";
import type { Request } from "express";
import { RequireAal2 } from "../auth/aal2.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { Public } from "../auth/public.decorator";
import { SubscriptionService } from "./subscription.service";

@Controller()
export class SubscriptionController {
  constructor(private readonly subscriptions: SubscriptionService) {}
  @Get("subscription")
  get(@CurrentUser() user: AuthenticatedUser) { return this.subscriptions.get(user); }
  @Post("subscription/checkout")
  @RequireAal2()
  checkout(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) { return this.subscriptions.checkout(user, body); }
  @Post("subscription/cancel")
  @RequireAal2()
  cancel(@CurrentUser() user: AuthenticatedUser) { return this.subscriptions.cancel(user); }
  @Post(["subscription/webhooks/razorpay", "webhooks/razorpay"])
  @Public()
  webhook(@Req() request: RawBodyRequest<Request>, @Headers("x-razorpay-signature") signature?: string, @Headers("x-razorpay-event-id") eventId?: string) {
    if (!request.rawBody) throw new BadRequestException("Raw webhook body is unavailable");
    return this.subscriptions.processWebhook(request.rawBody, signature, eventId);
  }
}

import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { ImportsService } from "./imports.service";
import { RequireSubscription } from "../subscription/subscription.decorator";
import { RequireAal2 } from "../auth/aal2.decorator";
import { Throttle } from "@nestjs/throttler";

@Controller("imports")
@RequireSubscription()
@RequireAal2()
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}
  @Post("preview")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  preview(@Body() body: unknown) { return this.imports.preview(body); }
  @Post("confirm")
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 2, ttl: 60_000 } })
  confirm(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) { return this.imports.confirm(user, body); }
  @Get()
  list(@CurrentUser() user: AuthenticatedUser) { return this.imports.list(user); }
  @Get(":id")
  detail(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) { return this.imports.detail(user, id); }
}

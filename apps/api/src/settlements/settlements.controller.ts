import { Controller, Get, Param, Query } from "@nestjs/common";
import { settlementQuerySchema } from "@ecommerce/shared";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { SettlementsService } from "./settlements.service";
import { RequireSubscription } from "../subscription/subscription.decorator";
import { RequireAal2 } from "../auth/aal2.decorator";

@Controller("settlements")
@RequireSubscription()
@RequireAal2()
export class SettlementsController {
  constructor(private readonly settlements: SettlementsService) {}
  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: unknown) { return this.settlements.list(user, settlementQuerySchema.parse(query)); }
  @Get(":id")
  detail(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) { return this.settlements.detail(user, id); }
}

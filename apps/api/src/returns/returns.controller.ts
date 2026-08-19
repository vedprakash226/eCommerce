import { Controller, Get, Query } from "@nestjs/common";
import { returnQuerySchema } from "@ecommerce/shared";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { ReturnsService } from "./returns.service";
import { RequireSubscription } from "../subscription/subscription.decorator";
import { RequireAal2 } from "../auth/aal2.decorator";

@Controller("returns")
@RequireSubscription()
@RequireAal2()
export class ReturnsController {
  constructor(private readonly returns: ReturnsService) {}
  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: unknown) { return this.returns.list(user, returnQuerySchema.parse(query)); }
}

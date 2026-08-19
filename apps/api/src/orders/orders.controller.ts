import { Controller, Get, Param, Query } from "@nestjs/common";
import { orderQuerySchema } from "@ecommerce/shared";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { OrdersService } from "./orders.service";
import { RequireSubscription } from "../subscription/subscription.decorator";
import { RequireAal2 } from "../auth/aal2.decorator";

@Controller("orders")
@RequireSubscription()
@RequireAal2()
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: unknown) { return this.orders.list(user, orderQuerySchema.parse(query)); }

  @Get(":id")
  detail(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) { return this.orders.detail(user, id); }
}

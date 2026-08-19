import { Body, Controller, Get, Param, Post, Put, Query } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { ProductsService } from "./products.service";
import { RequireSubscription } from "../subscription/subscription.decorator";
import { RequireAal2 } from "../auth/aal2.decorator";

@Controller()
@RequireSubscription()
@RequireAal2()
export class ProductsController {
  constructor(private readonly products: ProductsService) {}
  @Get("products")
  list(@CurrentUser() user: AuthenticatedUser, @Query("search") search?: string) { return this.products.list(user, search?.trim().slice(0, 120)); }
  @Post("products")
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) { return this.products.create(user, body); }
  @Put("products/:id/cost")
  setCost(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: unknown) { return this.products.setCost(user, id, body); }
  @Put("marketplace-products/:id/mapping")
  mapListing(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: unknown) { return this.products.mapListing(user, id, body); }
}

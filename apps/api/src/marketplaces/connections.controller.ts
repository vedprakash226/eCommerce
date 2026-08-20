import { Body, Controller, Get, Param, Post, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { z } from "zod";
import { RequireAal2 } from "../auth/aal2.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { Public } from "../auth/public.decorator";
import { parseRequestBody } from "../common/parse-request";
import { ConnectionsService } from "./connections.service";
import { RequireSubscription } from "../subscription/subscription.decorator";

const flipkartCallbackSchema = z.object({
  state: z.string().min(32).max(256),
  code: z.string().min(1).max(2_048)
});
const meeshoConnectionSchema = z.object({
  sellerId: z.string().trim().min(2).max(120).regex(/^[A-Za-z0-9._-]+$/),
  accessToken: z.string().trim().min(16).max(4_096)
});

@Controller()
export class ConnectionsController {
  constructor(private readonly connections: ConnectionsService) {}

  @Get("marketplaces")
  listMarketplaces() { return this.connections.listMarketplaces(); }

  @Get("marketplace-connections")
  @RequireAal2()
  list(@CurrentUser() user: AuthenticatedUser) { return this.connections.list(user); }

  @Post("marketplace-connections/meesho")
  @RequireAal2()
  @RequireSubscription()
  connectMeesho(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) {
    return this.connections.connectMeesho(user, parseRequestBody(meeshoConnectionSchema, body));
  }

  @Post("marketplace-connections/flipkart/authorization-sessions")
  @RequireAal2()
  @RequireSubscription()
  startFlipkart(@CurrentUser() user: AuthenticatedUser) { return this.connections.startFlipkartAuthorization(user); }

  @Get("marketplace-connections/flipkart/oauth/callback")
  @Public()
  async flipkartCallback(@Query() query: unknown, @Res() response: Response) {
    const { state, code } = flipkartCallbackSchema.parse(query);
    const redirect = await this.connections.completeFlipkartAuthorization({ state, code });
    response.redirect(303, redirect);
  }

  @Post("marketplace-connections/:id/health-check")
  @RequireAal2()
  @RequireSubscription()
  health(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) { return this.connections.healthCheck(user, id); }

  @Post("marketplace-connections/:id/disconnect")
  @RequireAal2()
  disconnect(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) { return this.connections.disconnect(user, id); }
}

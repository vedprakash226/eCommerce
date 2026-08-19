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

const importSourceSchema = z.object({ code: z.enum(["MEESHO", "CSV"]), displayName: z.string().trim().min(2).max(120) });
const amazonCallbackSchema = z.object({
  state: z.string().min(32).max(256),
  spapi_oauth_code: z.string().min(1).max(2_048),
  selling_partner_id: z.string().regex(/^[A-Z0-9]{1,256}$/)
});

@Controller()
export class ConnectionsController {
  constructor(private readonly connections: ConnectionsService) {}

  @Get("marketplaces")
  listMarketplaces() { return this.connections.listMarketplaces(); }

  @Get("marketplace-connections")
  @RequireAal2()
  list(@CurrentUser() user: AuthenticatedUser) { return this.connections.list(user); }

  @Post("marketplace-connections/import-sources")
  @RequireAal2()
  @RequireSubscription()
  createImportSource(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) {
    const input = parseRequestBody(importSourceSchema, body);
    return this.connections.createImportSource(user, input.code, input.displayName);
  }

  @Post("marketplace-connections/amazon/authorization-sessions")
  @RequireAal2()
  @RequireSubscription()
  startAmazon(@CurrentUser() user: AuthenticatedUser) { return this.connections.startAmazonAuthorization(user); }

  @Get("marketplace-connections/amazon/oauth/callback")
  @Public()
  async amazonCallback(@Query() query: unknown, @Res() response: Response) {
    const { state, spapi_oauth_code: code, selling_partner_id: externalSellerId } = amazonCallbackSchema.parse(query);
    const redirect = await this.connections.completeAmazonAuthorization({ state, code, externalSellerId });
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

import { Controller, Get, Param, Patch, Query } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { RequireSubscription } from "../subscription/subscription.decorator";
import { DashboardService } from "./dashboard.service";
import { RequireAal2 } from "../auth/aal2.decorator";

@Controller()
@RequireAal2()
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}
  @Get("dashboard")
  @RequireSubscription()
  overview(@CurrentUser() user: AuthenticatedUser, @Query("days") days?: string) {
    const parsed = Number(days ?? 30);
    return this.dashboard.overview(user, [7, 30, 90].includes(parsed) ? parsed : 30);
  }
  @Get("notifications")
  notifications(@CurrentUser() user: AuthenticatedUser) { return this.dashboard.notifications(user); }
  @Patch("notifications/:id/read")
  markRead(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) { return this.dashboard.markRead(user, id); }
}

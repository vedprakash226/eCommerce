import { Controller, Param, Post } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { SyncService } from "./sync.service";
import { RequireSubscription } from "../subscription/subscription.decorator";
import { RequireAal2 } from "../auth/aal2.decorator";

@Controller("marketplace-connections")
@RequireSubscription()
@RequireAal2()
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  @Post(":id/sync")
  enqueue(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.sync.enqueue(user, id);
  }
}

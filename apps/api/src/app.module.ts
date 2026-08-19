import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { ScheduleModule } from "@nestjs/schedule";
import { ThrottlerModule } from "@nestjs/throttler";
import { AccountGuard } from "./auth/account.guard";
import { ProfileCompletionGuard } from "./auth/profile-completion.guard";
import { Aal2Guard } from "./auth/aal2.guard";
import { AuthGuard } from "./auth/auth.guard";
import { MfaPolicyService } from "./auth/mfa-policy.service";
import { ApiExceptionFilter } from "./common/api-exception.filter";
import { validateEnv } from "./common/env";
import { PrismaService } from "./common/prisma.service";
import { RequestIdMiddleware } from "./common/request-id.middleware";
import { SellerContextService } from "./common/seller-context.service";
import { AuditService } from "./common/audit.service";
import { AuthenticatedThrottlerGuard } from "./common/authenticated-throttler.guard";
import { IpAbuseGuard } from "./common/ip-abuse.guard";
import { HealthController } from "./health.controller";
import { AmazonConnector } from "./marketplaces/amazon/amazon.connector";
import { ConnectionsController } from "./marketplaces/connections.controller";
import { ConnectionsService } from "./marketplaces/connections.service";
import { ConnectorRegistryService } from "./marketplaces/connector-registry.service";
import { CredentialVaultService } from "./marketplaces/credential-vault.service";
import { ProfileController } from "./profile/profile.controller";
import { ProfileService } from "./profile/profile.service";
import { SyncController } from "./sync/sync.controller";
import { SyncService } from "./sync/sync.service";
import { OrdersController } from "./orders/orders.controller";
import { OrdersService } from "./orders/orders.service";
import { ReturnsController } from "./returns/returns.controller";
import { ReturnsService } from "./returns/returns.service";
import { SettlementsController } from "./settlements/settlements.controller";
import { SettlementsService } from "./settlements/settlements.service";
import { ProductsController } from "./products/products.controller";
import { ProductsService } from "./products/products.service";
import { ImportsController } from "./imports/imports.controller";
import { ImportsService } from "./imports/imports.service";
import { SubscriptionController } from "./subscription/subscription.controller";
import { SubscriptionService } from "./subscription/subscription.service";
import { SubscriptionGuard } from "./subscription/subscription.guard";
import { DashboardController } from "./dashboard/dashboard.controller";
import { DashboardService } from "./dashboard/dashboard.service";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env.local", ".env"],
      validate: validateEnv
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])
  ],
  controllers: [HealthController, ProfileController, ConnectionsController, SyncController, OrdersController, ReturnsController, SettlementsController, ProductsController, ImportsController, SubscriptionController, DashboardController],
  providers: [
    PrismaService,
    SellerContextService,
    AuditService,
    MfaPolicyService,
    ProfileService,
    AmazonConnector,
    CredentialVaultService,
    ConnectorRegistryService,
    ConnectionsService,
    SyncService,
    OrdersService,
    ReturnsService,
    SettlementsService,
    ProductsService,
    ImportsService,
    SubscriptionService,
    DashboardService,
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    { provide: APP_GUARD, useClass: IpAbuseGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: AuthenticatedThrottlerGuard },
    { provide: APP_GUARD, useClass: AccountGuard },
    { provide: APP_GUARD, useClass: ProfileCompletionGuard },
    { provide: APP_GUARD, useClass: Aal2Guard },
    { provide: APP_GUARD, useClass: SubscriptionGuard }
  ]
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes("{*path}");
  }
}

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { HttpThrottlerGuard } from './common/guards/http-throttler.guard';

import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { PermissionGuard } from './common/guards/permission.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { StaffPermissionsGuard } from './common/guards/staff-permissions.guard';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { validateEnv } from './config/env.schema';
import { DatabaseModule } from './database/database.module';
import { AccessModule } from './modules/access/access.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuthModule } from './modules/auth/auth.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { JwtAuthGuard } from './modules/auth/jwt-auth.guard';
import { EmployeesModule } from './modules/employees/employees.module';
import { HealthModule } from './modules/health/health.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { BakiModule } from "./modules/baki/baki.module";
import { CreditorsModule } from "./modules/creditors/creditors.module";
import { ExpensesModule } from "./modules/expenses/expenses.module";
import { SalesModule } from "./modules/sales/sales.module";
import { OrdersModule } from './modules/orders/orders.module';
import { SiteSettingsModule } from './modules/site-settings/site-settings.module';
import { MessagingModule } from './modules/messaging/messaging.module';
import { FollowsModule } from './modules/follows/follows.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';

/**
 * Root module. Feature modules (users, shops, products, orders, ledger,
 * creditors, payments, notifications, chat, files, admin, audit) are
 * added here as they are built — see README for the planned structure.
 *
 * Global guard order matters: rate limit -> authentication (JWT) ->
 * role -> granular permission -> staff permissions. Ownership is
 * checked inside services.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    DatabaseModule,
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    AccessModule,
    AuthModule,
    CatalogModule,
    AdminModule,
    EmployeesModule,
    NotificationsModule,
    OrdersModule, SalesModule, ExpensesModule, BakiModule, CreditorsModule,
    SiteSettingsModule,
    MessagingModule,
    FollowsModule,
    DashboardModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: HttpThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
    { provide: APP_GUARD, useClass: StaffPermissionsGuard },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
  ],
})
export class AppModule {}

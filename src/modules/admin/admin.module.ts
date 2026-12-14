import { Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { Business } from "../../database/models/business.model";
import { Category } from "../../database/models/category.model";
import { EmployeeJoinRequest } from "../../database/models/employee-join-request.model";
import { Market } from "../../database/models/market.model";
import { PermissionRecord } from "../../database/models/permission.model";
import { Product } from "../../database/models/product.model";
import { RoleRecord } from "../../database/models/role.model";
import { SidebarMenuRecord } from "../../database/models/sidebar-menu.model";
import { SubscriptionPlan } from "../../database/models/subscription-plan.model";
import { User } from "../../database/models/user.model";
import { AuthModule } from "../auth/auth.module";
import { CatalogModule } from "../catalog/catalog.module";
import { AdminAccessService } from "./admin-access.service";
import { AdminManagedService } from "./admin-managed.service";
import { AdminSubscriptionPlansService } from "./admin-subscription-plans.service";
import { AdminUsersService } from "./admin-users.service";
import { AdminController } from "./admin.controller";

@Module({
  imports: [
    SequelizeModule.forFeature([
      User, Business, EmployeeJoinRequest, RoleRecord, PermissionRecord,
      SidebarMenuRecord, Category, Product, Market, SubscriptionPlan,
    ]),
    AuthModule, CatalogModule,
  ],
  controllers: [AdminController],
  providers: [AdminUsersService, AdminAccessService, AdminManagedService, AdminSubscriptionPlansService],
})
export class AdminModule {}

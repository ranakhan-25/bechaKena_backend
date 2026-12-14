import { Global, Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { AuditLog } from "../../database/models/audit-log.model";
import { Category } from "../../database/models/category.model";
import { Notification } from "../../database/models/notification.model";
import { PermissionRecord } from "../../database/models/permission.model";
import { RoleRecord } from "../../database/models/role.model";
import { SidebarMenuRecord } from "../../database/models/sidebar-menu.model";
import { User } from "../../database/models/user.model";
import { AccessService } from "./access.service";
import { SidebarMenusController } from "./sidebar-menus.controller";

/** Global: every feature module enforces permissions/menus via this. */
@Global()
@Module({
  imports: [SequelizeModule.forFeature([
    RoleRecord, PermissionRecord, SidebarMenuRecord, Category, AuditLog, Notification, User,
  ])],
  controllers: [SidebarMenusController],
  providers: [AccessService],
  exports: [AccessService],
})
export class AccessModule {}

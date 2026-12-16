import type { ModelCtor } from "sequelize-typescript";
import { AdminMessageLog } from "./admin-message-log.model";
import { AuditLog } from "./audit-log.model";
import { Business } from "./business.model";
import { Category } from "./category.model";
import { ContactMessage } from "./contact-message.model";
import { EmployeeJoinRequest } from "./employee-join-request.model";
import { Market } from "./market.model";
import { Notification } from "./notification.model";
import { Order } from "./order.model";
import { OtpCode } from "./otp-code.model";
import { PermissionRecord } from "./permission.model";
import { Product } from "./product.model";
import { ProductPriceHistory } from "./product-price-history.model";
import { ProductVariant } from "./product-variant.model";
import { RefreshToken } from "./refresh-token.model";
import { RoleRecord } from "./role.model";
import { SidebarMenuRecord } from "./sidebar-menu.model";
import { SiteSetting } from "./site-setting.model";
import { SubscriptionPlan } from "./subscription-plan.model";
import { User } from "./user.model";
export {
  AdminMessageLog, AuditLog, Business, Category, ContactMessage, EmployeeJoinRequest, Market,
  Notification, Order, OtpCode, ProductPriceHistory, PermissionRecord, Product, ProductVariant,
  RefreshToken, RoleRecord, SidebarMenuRecord, User,
};
export const databaseModels: ModelCtor[] = [
  User, Business, EmployeeJoinRequest, OtpCode, RefreshToken, Notification,
  Product, ProductVariant, ProductPriceHistory, Market, Category, RoleRecord, PermissionRecord,
  SidebarMenuRecord, AuditLog, Order, ContactMessage, SubscriptionPlan, SiteSetting, AdminMessageLog,
];

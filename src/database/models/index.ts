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
import { Creditor } from "./creditor.model";
import { CreditorEntry } from "./creditor-entry.model";
import { BakiCustomer } from "./baki-customer.model";
import { BakiEntry } from "./baki-entry.model";
import { Expense } from "./expense.model";
import { Sale } from "./sale.model";
import { Wishlist } from "./wishlist.model";
import { ProductVariant } from "./product-variant.model";
import { ProductAnalyticsEvent } from "./product-analytics-event.model";
import { Conversation } from "./conversation.model";
import { Message } from "./message.model";
import { BusinessFollow } from "./business-follow.model";
import { RefreshToken } from "./refresh-token.model";
import { RoleRecord } from "./role.model";
import { SidebarMenuRecord } from "./sidebar-menu.model";
import { SiteSetting } from "./site-setting.model";
import { SubscriptionPlan } from "./subscription-plan.model";
import { User } from "./user.model";
export {
  AdminMessageLog, AuditLog, Business, Category, ContactMessage, EmployeeJoinRequest, Market,
  Notification, Order, OtpCode, ProductPriceHistory, Wishlist, Sale, Expense, BakiCustomer, BakiEntry, Creditor, CreditorEntry, PermissionRecord, Product, ProductVariant,
  RefreshToken, RoleRecord, SidebarMenuRecord, User, ProductAnalyticsEvent,
  Conversation, Message, BusinessFollow,
};
export const databaseModels: ModelCtor[] = [
  User, Business, EmployeeJoinRequest, OtpCode, RefreshToken, Notification,
  Product, ProductVariant, ProductPriceHistory, Wishlist, Sale, Expense, BakiCustomer, BakiEntry, Creditor, CreditorEntry, Market, Category, RoleRecord, PermissionRecord,
  SidebarMenuRecord, AuditLog, Order, ContactMessage, SubscriptionPlan, SiteSetting, AdminMessageLog,
  ProductAnalyticsEvent, Conversation, Message, BusinessFollow,
];

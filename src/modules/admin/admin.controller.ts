import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query,
  UploadedFiles, UseInterceptors,
} from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "../../common/constants/roles";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/require-permission.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { catalogUploadOptions } from "../../common/utils/upload";
import type { BusinessFiles, MarketFiles, ProductFiles } from "../catalog/catalog.service";
import {
  AssignBusinessesDto, CreateBusinessDto, CreateMarketDto, CreateProductDto,
  ManagedStatusDto, UpdateManagedDto,
} from "../catalog/dto/catalog.dto";
import { AdminAccessService } from "./admin-access.service";
import { AdminComplaintsService } from "./admin-complaints.service";
import {
  AssignComplaintUserDto, ComplaintMessageDto, ComplaintStatusDto, SendNotificationDto,
} from "./dto/complaint.dto";
import { AdminManagedService } from "./admin-managed.service";
import { AdminSubscriptionPlansService } from "./admin-subscription-plans.service";
import { AdminUsersService, type AdminUserFiles } from "./admin-users.service";
import {
  AdminAssignDto, AdminCategoryDto, AdminCreateUserDto, AdminListUsersQueryDto,
  AdminPermissionDto, AdminRoleDto, AdminSidebarMenuDto, AdminSidebarMenuReorderDto,
  AdminSubscriptionPlanDto, AdminSubscriptionPlanStatusDto, AdminUpdatePermissionDto,
  AdminUpdateRoleDto, AdminUpdateSidebarMenuDto, AdminUpdateSubscriptionPlanDto,
  AdminUpdateUserDto,
} from "./dto/admin.dto";

/**
 * Admin full control (user rule, 2026-12-14). EVERY route here is
 * ADMIN-only, enforced server-side by the role guard plus the
 * granular permission for the action; deletes are soft deletes
 * with audit-log entries.
 */
@ApiTags("admin") @ApiCookieAuth() @Roles(Role.ADMIN)
@Controller("admin")
export class AdminController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly accessAdmin: AdminAccessService,
    private readonly managed: AdminManagedService,
    private readonly subscriptionPlans: AdminSubscriptionPlansService,
    private readonly complaints: AdminComplaintsService,
  ) {}

  // ---------- complaints (অভিযোগ ও বিরোধ) ----------
  @Get("complaints") @RequirePermission("complaint.view")
  listComplaints() { return this.complaints.list(); }

  @Get("complaints/:id") @RequirePermission("complaint.view")
  getComplaint(@Param("id") id: string) { return this.complaints.get(id); }

  @Patch("complaints/:id/related") @RequirePermission("complaint.resolve")
  assignComplaintUser(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string, @Body() dto: AssignComplaintUserDto,
  ) { return this.complaints.assignRelated(admin, id, dto); }

  @Patch("complaints/:id/status") @RequirePermission("complaint.resolve")
  setComplaintStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string, @Body() dto: ComplaintStatusDto,
  ) { return this.complaints.setStatus(admin, id, dto); }

  @Post("complaints/:id/message") @RequirePermission("complaint.resolve")
  messageComplaintUser(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string, @Body() dto: ComplaintMessageDto,
  ) { return this.complaints.messageUser(admin, id, dto); }

  // ---------- users ----------
  @Get("users") @RequirePermission("user.view")
  listUsers(@Query() q: AdminListUsersQueryDto) { return this.users.list(q); }

  @Get("users/:id") @RequirePermission("user.view")
  getUser(@Param("id") id: string) { return this.users.get(id); }

  @Post("users") @RequirePermission("user.create") @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "Create user under any role (incl. dynamic); ব্যবসায়ী/কর্মচারী fields included" })
  @UseInterceptors(FileFieldsInterceptor([
    { name: "images", maxCount: 10 }, { name: "image", maxCount: 1 },
    { name: "businessImages", maxCount: 10 }, { name: "businessImage", maxCount: 1 },
    { name: "businessVideo", maxCount: 1 },
  ], catalogUploadOptions))
  createUser(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: AdminCreateUserDto,
    @UploadedFiles() files: AdminUserFiles,
  ) { return this.users.create(admin, dto, files ?? {}); }

  @Patch("users/:id") @RequirePermission("user.update")
  updateUser(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string, @Body() dto: AdminUpdateUserDto,
  ) { return this.users.update(admin, id, dto); }

  @Post("users/:id/assign") @RequirePermission("role.assign")
  assignUser(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string, @Body() dto: AdminAssignDto,
  ) { return this.users.assign(admin, id, dto); }

  @Post("users/:id/approve") @RequirePermission("user.update")
  approveUser(@CurrentUser() admin: AuthenticatedUser, @Param("id") id: string) {
    return this.users.approve(admin, id);
  }

  @Post("users/:id/reject") @RequirePermission("user.reject")
  rejectUser(@CurrentUser() admin: AuthenticatedUser, @Param("id") id: string) {
    return this.users.reject(admin, id);
  }

  @Post("users/:id/ban") @RequirePermission("user.ban")
  banUser(@CurrentUser() admin: AuthenticatedUser, @Param("id") id: string) {
    return this.users.ban(admin, id);
  }

  @Post("users/:id/unban") @RequirePermission("user.ban")
  unbanUser(@CurrentUser() admin: AuthenticatedUser, @Param("id") id: string) {
    return this.users.unban(admin, id);
  }

  @Delete("users/:id") @RequirePermission("user.delete")
  deleteUser(@CurrentUser() admin: AuthenticatedUser, @Param("id") id: string) {
    return this.users.delete(admin, id);
  }

  @Post("users/:id/notify") @RequirePermission("notification.send")
  notifyUser(@CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string, @Body() dto: SendNotificationDto) {
    return this.complaints.sendNotification(admin, id, dto);
  }

  @Post("users/:id/restore") @RequirePermission("user.restore")
  restoreUser(@CurrentUser() admin: AuthenticatedUser, @Param("id") id: string) {
    return this.users.restore(admin, id);
  }

  // ---------- roles & permissions ----------
  @Get("roles") @RequirePermission("role.view")
  listRoles() { return this.accessAdmin.listRoles(); }

  @Post("roles") @RequirePermission("role.create")
  createRole(@CurrentUser() admin: AuthenticatedUser, @Body() dto: AdminRoleDto) {
    return this.accessAdmin.createRole(admin, dto);
  }

  @Patch("roles/:key") @RequirePermission("role.update")
  updateRole(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("key") key: string, @Body() dto: AdminUpdateRoleDto,
  ) { return this.accessAdmin.updateRole(admin, key, dto); }

  @Delete("roles/:key") @RequirePermission("role.delete")
  deleteRole(@CurrentUser() admin: AuthenticatedUser, @Param("key") key: string) {
    return this.accessAdmin.deleteRole(admin, key);
  }

  @Get("permissions") @RequirePermission("role.view")
  listPermissions() { return this.accessAdmin.listPermissions(); }

  @Post("permissions") @RequirePermission("permission.create")
  createPermission(@CurrentUser() admin: AuthenticatedUser, @Body() dto: AdminPermissionDto) {
    return this.accessAdmin.createPermission(admin, dto);
  }

  @Patch("permissions/:key") @RequirePermission("permission.update")
  updatePermission(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("key") key: string, @Body() dto: AdminUpdatePermissionDto,
  ) { return this.accessAdmin.updatePermission(admin, key, dto); }

  @Delete("permissions/:key") @RequirePermission("permission.delete")
  deletePermission(@CurrentUser() admin: AuthenticatedUser, @Param("key") key: string) {
    return this.accessAdmin.deletePermission(admin, key);
  }

  // ---------- sidebar menus ----------
  @Get("sidebar-menus") @RequirePermission("sidebar.assign")
  listMenus() { return this.accessAdmin.listMenus(); }

  @Post("sidebar-menus") @RequirePermission("sidebar.create")
  createMenu(@CurrentUser() admin: AuthenticatedUser, @Body() dto: AdminSidebarMenuDto) {
    return this.accessAdmin.createMenu(admin, dto);
  }

  @Post("sidebar-menus/reorder") @RequirePermission("sidebar.update")
  @ApiOperation({ summary: "Drag-reorder / nest sidebar menus (cycle-checked)" })
  reorderMenus(@CurrentUser() admin: AuthenticatedUser, @Body() dto: AdminSidebarMenuReorderDto) {
    return this.accessAdmin.reorderMenus(admin, dto);
  }

  @Post("sidebar-menus/sync") @RequirePermission("sidebar.create")
  @ApiOperation({ summary: "Sync from Modules: insert missing seed menus/permissions only" })
  syncMenus(@CurrentUser() admin: AuthenticatedUser) {
    return this.accessAdmin.syncMenus(admin);
  }

  @Patch("sidebar-menus/:key") @RequirePermission("sidebar.update")
  updateMenu(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("key") key: string, @Body() dto: AdminUpdateSidebarMenuDto,
  ) { return this.accessAdmin.updateMenu(admin, key, dto); }

  @Delete("sidebar-menus/:key") @RequirePermission("sidebar.delete")
  deleteMenu(@CurrentUser() admin: AuthenticatedUser, @Param("key") key: string) {
    return this.accessAdmin.deleteMenu(admin, key);
  }

  // ---------- subscription plans ----------
  @Get("subscription-plans") @RequirePermission("subscription.view")
  listSubscriptionPlans() { return this.subscriptionPlans.list(); }

  @Post("subscription-plans") @RequirePermission("subscription.create")
  createSubscriptionPlan(@CurrentUser() admin: AuthenticatedUser, @Body() dto: AdminSubscriptionPlanDto) {
    return this.subscriptionPlans.create(admin, dto);
  }

  @Patch("subscription-plans/:id") @RequirePermission("subscription.update")
  updateSubscriptionPlan(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string, @Body() dto: AdminUpdateSubscriptionPlanDto,
  ) { return this.subscriptionPlans.update(admin, id, dto); }

  @Post("subscription-plans/:id/status") @RequirePermission("subscription.update")
  subscriptionPlanStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string, @Body() dto: AdminSubscriptionPlanStatusDto,
  ) { return this.subscriptionPlans.setStatus(admin, id, dto); }

  @Delete("subscription-plans/:id") @RequirePermission("subscription.delete")
  deleteSubscriptionPlan(@CurrentUser() admin: AuthenticatedUser, @Param("id") id: string) {
    return this.subscriptionPlans.delete(admin, id);
  }

  @Post("subscription-plans/:id/restore") @RequirePermission("subscription.restore")
  restoreSubscriptionPlan(@CurrentUser() admin: AuthenticatedUser, @Param("id") id: string) {
    return this.subscriptionPlans.restore(admin, id);
  }

  // ---------- categories ----------
  @Get("categories") @RequirePermission("category.view")
  listCategories() { return this.accessAdmin.listCategories(); }

  @Post("categories") @RequirePermission("category.create") @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileFieldsInterceptor([{ name: "images", maxCount: 10 }, { name: "image", maxCount: 1 }], catalogUploadOptions))
  createCategory(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: AdminCategoryDto,
    @UploadedFiles() files: MarketFiles,
  ) { return this.accessAdmin.createCategory(admin, dto, files?.image?.[0]); }

  @Patch("categories/:key") @RequirePermission("category.update") @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileFieldsInterceptor([{ name: "images", maxCount: 10 }, { name: "image", maxCount: 1 }], catalogUploadOptions))
  updateCategory(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("key") key: string, @Body() dto: AdminCategoryDto,
    @UploadedFiles() files: MarketFiles,
  ) { return this.accessAdmin.updateCategory(admin, key, dto, files?.image?.[0]); }

  @Delete("categories/:key") @RequirePermission("category.delete")
  deleteCategory(@CurrentUser() admin: AuthenticatedUser, @Param("key") key: string) {
    return this.accessAdmin.deleteCategory(admin, key);
  }

  @Post("categories/:key/restore") @RequirePermission("category.update")
  restoreCategory(@CurrentUser() admin: AuthenticatedUser, @Param("key") key: string) {
    return this.accessAdmin.restoreCategory(admin, key);
  }

  // ---------- products ----------
  @Get("products") @RequirePermission("product.view")
  listProducts() { return this.managed.list("products"); }

  @Post("products") @RequirePermission("product.create") @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileFieldsInterceptor([{ name: "images", maxCount: 10 }, { name: "video", maxCount: 1 }], catalogUploadOptions))
  createProduct(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: CreateProductDto, @UploadedFiles() files: ProductFiles,
  ) { return this.managed.createProduct(admin, dto, files ?? {}); }

  @Patch("products/:id") @RequirePermission("product.update")
  updateProduct(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string, @Body() dto: UpdateManagedDto,
  ) { return this.managed.update(admin, "products", id, dto); }

  @Post("products/:id/status") @RequirePermission("product.update")
  productStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string, @Body() dto: ManagedStatusDto,
  ) { return this.managed.setStatus(admin, "products", id, dto); }

  @Delete("products/:id") @RequirePermission("product.delete")
  deleteProduct(@CurrentUser() admin: AuthenticatedUser, @Param("id") id: string) {
    return this.managed.delete(admin, "products", id);
  }

  @Post("products/:id/restore") @RequirePermission("product.restore")
  restoreProduct(@CurrentUser() admin: AuthenticatedUser, @Param("id") id: string) {
    return this.managed.restore(admin, "products", id);
  }

  // ---------- businesses ----------
  @Get("businesses") @RequirePermission("business.view")
  listBusinesses() { return this.managed.list("businesses"); }

  @Post("businesses") @RequirePermission("business.create") @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileFieldsInterceptor([
    { name: "businessImages", maxCount: 10 }, { name: "businessImage", maxCount: 1 }, { name: "businessVideo", maxCount: 1 },
  ], catalogUploadOptions))
  createBusiness(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: CreateBusinessDto, @UploadedFiles() files: BusinessFiles,
  ) { return this.managed.createBusiness(admin, dto, files ?? {}); }

  @Get("businesses/:id") @RequirePermission("business.view")
  getBusiness(@Param("id") id: string) { return this.managed.getBusiness(id); }

  @Patch("businesses/:id") @RequirePermission("business.update")
  updateBusiness(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string, @Body() dto: UpdateManagedDto,
  ) { return this.managed.update(admin, "businesses", id, dto); }

  @Post("businesses/:id/status") @RequirePermission("business.suspend")
  businessStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string, @Body() dto: ManagedStatusDto,
  ) { return this.managed.setStatus(admin, "businesses", id, dto); }

  @Post("businesses/:id/approve") @RequirePermission("business.approve")
  approveBusiness(@CurrentUser() admin: AuthenticatedUser, @Param("id") id: string) {
    return this.managed.approveBusiness(admin, id);
  }

  @Delete("businesses/:id") @RequirePermission("business.delete")
  deleteBusiness(@CurrentUser() admin: AuthenticatedUser, @Param("id") id: string) {
    return this.managed.delete(admin, "businesses", id);
  }

  @Post("businesses/:id/restore") @RequirePermission("business.restore")
  restoreBusiness(@CurrentUser() admin: AuthenticatedUser, @Param("id") id: string) {
    return this.managed.restore(admin, "businesses", id);
  }

  // ---------- markets ----------
  @Get("markets") @RequirePermission("market.view")
  listMarkets() { return this.managed.list("markets"); }

  @Post("markets") @RequirePermission("market.create") @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "Admin creates a market directly (approved immediately)" })
  @UseInterceptors(FileFieldsInterceptor([{ name: "images", maxCount: 10 }, { name: "image", maxCount: 1 }, { name: "video", maxCount: 1 }], catalogUploadOptions))
  createMarket(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: CreateMarketDto, @UploadedFiles() files: MarketFiles,
  ) { return this.managed.createMarket(admin, dto, files ?? {}); }

  @Get("markets/:id") @RequirePermission("market.view")
  getMarket(@Param("id") id: string) { return this.managed.getMarket(id); }

  @Post("markets/:id/businesses") @RequirePermission("market.update")
  assignMarketBusinesses(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string, @Body() dto: AssignBusinessesDto,
  ) { return this.managed.assignMarketBusinesses(admin, id, dto); }

  @Patch("markets/:id") @RequirePermission("market.update")
  updateMarket(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string, @Body() dto: UpdateManagedDto,
  ) { return this.managed.update(admin, "markets", id, dto); }

  @Post("markets/:id/status") @RequirePermission("market.approve")
  marketStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("id") id: string, @Body() dto: ManagedStatusDto,
  ) { return this.managed.setStatus(admin, "markets", id, dto); }

  @Delete("markets/:id") @RequirePermission("market.delete")
  deleteMarket(@CurrentUser() admin: AuthenticatedUser, @Param("id") id: string) {
    return this.managed.delete(admin, "markets", id);
  }

  @Post("markets/:id/restore") @RequirePermission("market.update")
  restoreMarket(@CurrentUser() admin: AuthenticatedUser, @Param("id") id: string) {
    return this.managed.restore(admin, "markets", id);
  }
}

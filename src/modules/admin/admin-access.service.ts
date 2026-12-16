import {
  BadRequestException, ConflictException, ForbiddenException,
  Injectable, NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectModel } from "@nestjs/sequelize";
import { Role } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { createdIso, shapeCategory, updatedIso } from "../../common/utils/shape";
import { assertImageSizes, uploadedFileUrl } from "../../common/utils/upload";
import type { Env } from "../../config/env.schema";
import { Business } from "../../database/models/business.model";
import { Category } from "../../database/models/category.model";
import { PermissionRecord } from "../../database/models/permission.model";
import { Product } from "../../database/models/product.model";
import { RoleRecord } from "../../database/models/role.model";
import { SidebarMenuRecord } from "../../database/models/sidebar-menu.model";
import { User } from "../../database/models/user.model";
import { AccessService } from "../access/access.service";
import type {
  AdminCategoryDto, AdminPermissionDto, AdminRoleDto, AdminSidebarMenuDto,
  AdminSidebarMenuReorderDto, AdminUpdatePermissionDto, AdminUpdateRoleDto,
  AdminUpdateSidebarMenuDto,
} from "./dto/admin.dto";

/**
 * Admin roles / permissions / sidebar menus / categories
 * (user rules, 2026-12-14): dynamic, tick-based, soft delete,
 * built-in roles (especially ADMIN) protected, role with users
 * cannot be deleted, deleted permission/menu is removed from
 * every role/user tick list, category in use cannot be deleted.
 */
@Injectable()
export class AdminAccessService {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly access: AccessService,
    @InjectModel(RoleRecord) private readonly roles: typeof RoleRecord,
    @InjectModel(PermissionRecord) private readonly permissions: typeof PermissionRecord,
    @InjectModel(SidebarMenuRecord) private readonly menus: typeof SidebarMenuRecord,
    @InjectModel(Category) private readonly categories: typeof Category,
    @InjectModel(User) private readonly users: typeof User,
    @InjectModel(Product) private readonly products: typeof Product,
    @InjectModel(Business) private readonly businesses: typeof Business,
  ) {}

  // ---------- roles ----------
  private shapeRole(r: RoleRecord, userCount = 0) {
    return {
      id: r.id, key: r.key, name: r.nameBn, nameBn: r.nameBn, nameEn: r.nameEn,
      description: r.description ?? null, isBuiltIn: r.isBuiltIn,
      permissions: r.permissions ?? [], menus: r.menus ?? [], userCount,
      permissionCount: (r.permissions ?? []).length,
      createdAt: createdIso(r), updatedAt: updatedIso(r),
    };
  }

  async listRoles() {
    await this.access.ensureSeeded();
    const rows = await this.roles.findAll({ order: [["createdAt", "ASC"]] });
    const users = await this.users.findAll({ attributes: ["role"] });
    const counts = new Map<string, number>();
    for (const u of users) counts.set(u.role, (counts.get(u.role) ?? 0) + 1);
    return { items: rows.map((r) => this.shapeRole(r, counts.get(r.key) ?? 0)) };
  }

  async createRole(admin: AuthenticatedUser, dto: AdminRoleDto) {
    await this.access.ensureSeeded();
    await this.access.assertValidTicks(dto.permissions, dto.menus, dto.key);
    const existing = await this.roles.findOne({ where: { key: dto.key }, paranoid: false });
    if (existing && !existing.get("deletedAt"))
      throw new ConflictException(`এই key দিয়ে রোল আগেই আছে: ${dto.key}`);
    const row = existing
      ? await existing.restore().then(() => existing.update({
          nameBn: dto.nameBn, nameEn: dto.nameEn,
          description: dto.description ?? null,
          permissions: dto.permissions, menus: dto.menus, isBuiltIn: false,
        } as never)).then(() => existing)
      : await this.roles.create({
          key: dto.key, nameBn: dto.nameBn, nameEn: dto.nameEn,
          description: dto.description ?? null, isBuiltIn: false,
          permissions: dto.permissions, menus: dto.menus,
        } as never);
    this.access.invalidateRoleCache();
    await this.access.audit(admin, "role.create", "role", row.key, null, { nameBn: row.nameBn });
    return this.shapeRole(row, 0);
  }

  async updateRole(admin: AuthenticatedUser, key: string, dto: AdminUpdateRoleDto) {
    const row = await this.roles.findOne({ where: { key } });
    if (!row) throw new NotFoundException("রোল পাওয়া যায়নি");
    await this.access.assertValidTicks(dto.permissions, dto.menus, key);
    const before = { nameBn: row.nameBn, permissions: row.permissions, menus: row.menus };
    await row.update({
      ...(dto.nameBn ? { nameBn: dto.nameBn } : {}),
      ...(dto.nameEn ? { nameEn: dto.nameEn } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.permissions !== undefined ? { permissions: dto.permissions } : {}),
      ...(dto.menus !== undefined ? { menus: dto.menus } : {}),
    } as never);
    this.access.invalidateRoleCache();
    await this.access.audit(admin, "role.update", "role", key,
      before as Record<string, unknown>,
      { nameBn: row.nameBn, permissions: row.permissions, menus: row.menus });
    const userCount = await this.users.count({ where: { role: key } });
    return this.shapeRole(row, userCount);
  }

  async deleteRole(admin: AuthenticatedUser, key: string) {
    const row = await this.roles.findOne({ where: { key } });
    if (!row) throw new NotFoundException("রোল পাওয়া যায়নি");
    if (row.isBuiltIn || key === Role.ADMIN)
      throw new ForbiddenException("মূল রোল (বিশেষ করে অ্যাডমিন) মুছে ফেলা যাবে না");
    const userCount = await this.users.count({ where: { role: key } });
    if (userCount > 0)
      throw new ConflictException(
        `এই রোলে ${userCount} জন ব্যবহারকারী আছেন। আগে তাদের অন্য রোলে সরান, তারপর রোল মুছুন।`,
      );
    await row.destroy();
    this.access.invalidateRoleCache();
    await this.access.audit(admin, "role.delete", "role", key, { nameBn: row.nameBn }, null);
    return this.shapeRole(row, 0);
  }

  // ---------- permissions ----------
  private shapePermission(p: PermissionRecord) {
    return {
      id: p.id, key: p.key, nameBn: p.nameBn, nameEn: p.nameEn, module: p.module,
      description: p.description ?? null, isBuiltIn: p.isBuiltIn,
      resource: p.module, action: p.key.split(".").slice(1).join(".") || p.key,
      createdAt: createdIso(p), updatedAt: updatedIso(p),
    };
  }

  async listPermissions() {
    await this.access.ensureSeeded();
    const rows = await this.permissions.findAll({ order: [["module", "ASC"], ["key", "ASC"]] });
    return { items: rows.map((p) => this.shapePermission(p)) };
  }

  async createPermission(admin: AuthenticatedUser, dto: AdminPermissionDto) {
    await this.access.ensureSeeded();
    const existing = await this.permissions.findOne({ where: { key: dto.key }, paranoid: false });
    if (existing && !existing.get("deletedAt"))
      throw new ConflictException(`এই key দিয়ে পারমিশন আগেই আছে: ${dto.key}`);
    const row = existing
      ? await existing.restore().then(() => existing.update({
          nameBn: dto.nameBn, nameEn: dto.nameEn, module: dto.module,
          description: dto.description ?? null,
        } as never)).then(() => existing)
      : await this.permissions.create({ ...dto, description: dto.description ?? null } as never);
    await this.access.audit(admin, "permission.create", "permission", row.key, null, { nameBn: row.nameBn });
    return this.shapePermission(row);
  }

  async updatePermission(admin: AuthenticatedUser, key: string, dto: AdminUpdatePermissionDto) {
    const row = await this.permissions.findOne({ where: { key } });
    if (!row) throw new NotFoundException("পারমিশন পাওয়া যায়নি");
    await row.update({
      ...(dto.nameBn ? { nameBn: dto.nameBn } : {}),
      ...(dto.nameEn ? { nameEn: dto.nameEn } : {}),
      ...(dto.module ? { module: dto.module } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
    } as never);
    await this.access.audit(admin, "permission.update", "permission", key, null, { nameBn: row.nameBn });
    return this.shapePermission(row);
  }

  async deletePermission(admin: AuthenticatedUser, key: string) {
    const row = await this.permissions.findOne({ where: { key } });
    if (!row) throw new NotFoundException("পারমিশন পাওয়া যায়নি");
    await row.destroy();
    // Remove the key from every role/user tick list.
    for (const role of await this.roles.findAll({ paranoid: false })) {
      if (role.permissions?.includes(key))
        await role.update({ permissions: role.permissions.filter((p) => p !== key) } as never);
    }
    for (const user of await this.users.findAll({ paranoid: false })) {
      if (user.permissions?.includes(key))
        await user.update({ permissions: user.permissions.filter((p) => p !== key) } as never);
    }
    this.access.invalidateRoleCache();
    await this.access.audit(admin, "permission.delete", "permission", key, { nameBn: row.nameBn }, null);
    return this.shapePermission(row);
  }

  // ---------- sidebar menus ----------
  private shapeMenu(m: SidebarMenuRecord) {
    return {
      id: m.id, key: m.key, labelBn: m.labelBn, labelEn: m.labelEn, icon: m.icon,
      route: m.route ?? null, order: m.order, isActive: m.isActive,
      parentKey: m.parentKey ?? null,
      targetModule: m.targetModule ?? "all",
      visibility: m.visibility ?? "all",
    };
  }

  async listMenus() {
    await this.access.ensureSeeded();
    const rows = await this.menus.findAll({ order: [["order", "ASC"], ["createdAt", "ASC"]] });
    return { items: rows.map((m) => this.shapeMenu(m)) };
  }

  /**
   * Parent must exist (live), not be the menu itself, and not be
   * one of its descendants (walking the parent's ancestors must
   * never reach the menu — that would create a cycle).
   */
  private async assertValidParent(menuKey: string, parentKey: string | null) {
    if (!parentKey) return;
    if (parentKey === menuKey)
      throw new BadRequestException("মেনু নিজেই নিজের মূল (parent) হতে পারবে না");
    const rows = await this.menus.findAll({ attributes: ["key", "parentKey"] });
    const parentOf = new Map(rows.map((r) => [r.key, r.parentKey ?? null]));
    if (!parentOf.has(parentKey))
      throw new BadRequestException(`মূল মেনু পাওয়া যায়নি: ${parentKey}`);
    const seen = new Set<string>();
    let cur: string | null = parentKey;
    while (cur && !seen.has(cur)) {
      if (cur === menuKey)
        throw new BadRequestException("মেনুকে তার নিজের ভিতরের মেনুর (descendant) নিচে রাখা যাবে না");
      seen.add(cur);
      cur = parentOf.get(cur) ?? null;
    }
  }

  /**
   * A newly added menu must actually APPEAR in its role's sidebar
   * (user rule, 2026-12-14): visibility is only a filter — the
   * sidebar renders the role's tick list, so the new key is added
   * to the target role(s)' default menus (before সেটিংস when
   * present). Per-user overrides still win for users who have
   * them; other roles never get the key.
   */
  private async addMenuToTargetRoles(
    key: string, visibility?: string | null, targetModule?: string | null,
  ) {
    const moduleRole: Record<string, string> = {
      admin: "ADMIN", business: "SHOPKEEPER",
      customer: "CUSTOMER", employee: "EMPLOYEE",
    };
    let targets: string[] | null = null;
    if (visibility && visibility !== "all") targets = [visibility];
    else if (targetModule && moduleRole[targetModule]) targets = [moduleRole[targetModule]];
    const roles = await this.roles.findAll({ paranoid: false });
    for (const role of roles) {
      if (["settings", "adminSettings"].includes(key) && role.key !== "ADMIN") continue;
      if (targets && !targets.includes(role.key)) continue;
      const menus = role.menus ?? [];
      if (menus.includes(key)) continue;
      const settingsAt = menus.indexOf("settings");
      const adminSettingsAt = menus.indexOf("adminSettings");
      const at = settingsAt >= 0 && adminSettingsAt >= 0
        ? Math.min(settingsAt, adminSettingsAt)
        : Math.max(settingsAt, adminSettingsAt);
      const next = at >= 0
        ? [...menus.slice(0, at), key, ...menus.slice(at)]
        : [...menus, key];
      await role.update({ menus: next } as never);
    }
    this.access.invalidateRoleCache();
  }

  async createMenu(admin: AuthenticatedUser, dto: AdminSidebarMenuDto) {
    await this.access.ensureSeeded();
    if (["settings", "adminSettings"].includes(dto.key) &&
        (dto.visibility !== "ADMIN" || dto.targetModule !== "admin"))
      throw new BadRequestException(
        "সেটিংস menu শুধু admin-এর — অন্য role-কে দেওয়া যাবে না");
    const parentKey = dto.parentKey || null;
    await this.assertValidParent(dto.key, parentKey);
    const existing = await this.menus.findOne({ where: { key: dto.key }, paranoid: false });
    if (existing && !existing.get("deletedAt"))
      throw new ConflictException(`এই key দিয়ে মেনু আগেই আছে: ${dto.key}`);
    const values = {
      key: dto.key, labelBn: dto.labelBn, labelEn: dto.labelEn, icon: dto.icon,
      route: dto.route || null, order: dto.order, isActive: dto.isActive,
      parentKey, targetModule: dto.targetModule || "all",
      visibility: dto.visibility || "all",
    };
    const row = existing
      ? await existing.restore().then(() => existing.update(values as never)).then(() => existing)
      : await this.menus.create(values as never);
    await this.addMenuToTargetRoles(row.key, values.visibility, values.targetModule);
    await this.access.audit(admin, "sidebar.create", "sidebar_menu", row.key, null, { labelBn: row.labelBn });
    return this.shapeMenu(row);
  }

  async updateMenu(admin: AuthenticatedUser, key: string, dto: AdminUpdateSidebarMenuDto) {
    const row = await this.menus.findOne({ where: { key } });
    if (!row) throw new NotFoundException("মেনু পাওয়া যায়নি");
    if (["settings", "adminSettings"].includes(key) &&
        ((dto.visibility !== undefined && dto.visibility !== "ADMIN") ||
         (dto.targetModule !== undefined && dto.targetModule !== "admin")))
      throw new BadRequestException(
        "সেটিংস menu শুধু admin-এর — অন্য role-কে দেওয়া যাবে না");
    const patch: Record<string, unknown> = { ...dto };
    delete patch.key;
    if (dto.route !== undefined) patch.route = dto.route || null;
    if (dto.parentKey !== undefined) {
      patch.parentKey = dto.parentKey || null;
      await this.assertValidParent(key, patch.parentKey as string | null);
    }
    await row.update(patch as never);
    if (dto.visibility !== undefined || dto.targetModule !== undefined)
      await this.addMenuToTargetRoles(key, row.visibility, row.targetModule);
    await this.access.audit(admin, "sidebar.update", "sidebar_menu", key, null, { labelBn: row.labelBn, order: row.order });
    return this.shapeMenu(row);
  }

  /** Drag-reorder/nest: validate the resulting tree, then persist. */
  async reorderMenus(admin: AuthenticatedUser, dto: AdminSidebarMenuReorderDto) {
    await this.access.ensureSeeded();
    const items = dto.items ?? [];
    const keys = items.map((i) => i.key);
    if (new Set(keys).size !== keys.length)
      throw new BadRequestException("একই মেনু একাধিকবার পাঠানো হয়েছে");
    const rows = await this.menus.findAll({ attributes: ["key", "parentKey"] });
    const parentOf = new Map(rows.map((r) => [r.key, r.parentKey ?? null]));
    const unknown = keys.filter((k) => !parentOf.has(k));
    if (unknown.length)
      throw new BadRequestException(`অজানা সাইডবার মেনু: ${unknown.join(", ")}`);
    for (const item of items) {
      const parentKey = item.parentKey || null;
      if (parentKey === item.key)
        throw new BadRequestException("মেনু নিজেই নিজের মূল (parent) হতে পারবে না");
      if (parentKey && !parentOf.has(parentKey))
        throw new BadRequestException(`মূল মেনু পাওয়া যায়নি: ${parentKey}`);
      parentOf.set(item.key, parentKey);
    }
    // Cycle check on the resulting tree.
    for (const key of parentOf.keys()) {
      const seen = new Set<string>();
      let cur: string | null = key;
      while (cur) {
        if (seen.has(cur))
          throw new BadRequestException("মেনুর গঠনে চক্র (cycle) তৈরি হবে, এভাবে সাজানো যাবে না");
        seen.add(cur);
        cur = parentOf.get(cur) ?? null;
      }
    }
    for (const item of items) {
      await this.menus.update(
        { parentKey: item.parentKey || null, order: item.order } as never,
        { where: { key: item.key } },
      );
    }
    await this.access.audit(admin, "sidebar.reorder", "sidebar_menu", null,
      null, { count: items.length }, { keys });
    return this.listMenus();
  }

  /** "Sync from Modules": insert-missing-only catalogue pass. */
  async syncMenus(admin: AuthenticatedUser) {
    await this.access.syncCatalogue();
    await this.access.audit(admin, "sidebar.sync", "sidebar_menu", null, null, null);
    return this.listMenus();
  }

  async deleteMenu(admin: AuthenticatedUser, key: string) {
    const row = await this.menus.findOne({ where: { key } });
    if (!row) throw new NotFoundException("মেনু পাওয়া যায়নি");
    // Children move up to the deleted menu's parent (or root) —
    // they are never orphan-deleted with the group.
    await this.menus.update(
      { parentKey: row.parentKey ?? null } as never,
      { where: { parentKey: key }, paranoid: false },
    );
    await row.destroy();
    for (const role of await this.roles.findAll({ paranoid: false })) {
      if (role.menus?.includes(key))
        await role.update({ menus: role.menus.filter((m) => m !== key) } as never);
    }
    for (const user of await this.users.findAll({ paranoid: false })) {
      if (user.menus?.includes(key))
        await user.update({ menus: user.menus.filter((m) => m !== key) } as never);
    }
    this.access.invalidateRoleCache();
    await this.access.audit(admin, "sidebar.delete", "sidebar_menu", key, { labelBn: row.labelBn }, null);
    return this.shapeMenu(row);
  }

  // ---------- categories ----------
  private async categoryCounts() {
    const [products, businesses] = await Promise.all([
      this.products.findAll({ attributes: ["category"] }),
      this.businesses.findAll({ attributes: ["category"] }),
    ]);
    const map = new Map<string, { productCount: number; businessCount: number }>();
    for (const p of products) {
      const e = map.get(p.category) ?? { productCount: 0, businessCount: 0 };
      e.productCount += 1; map.set(p.category, e);
    }
    for (const b of businesses) {
      const e = map.get(b.category) ?? { productCount: 0, businessCount: 0 };
      e.businessCount += 1; map.set(b.category, e);
    }
    return map;
  }

  async listCategories() {
    await this.access.ensureSeeded();
    const [rows, counts] = await Promise.all([
      this.categories.findAll({ order: [["order", "ASC"], ["createdAt", "ASC"]], paranoid: false }),
      this.categoryCounts(),
    ]);
    return { items: rows.map((c) => shapeCategory(c, counts.get(c.key))) };
  }

  private categoryPatch(dto: AdminCategoryDto, image?: Express.Multer.File) {
    const order = dto.order == null || dto.order === "" ? undefined : Number(dto.order);
    if (order !== undefined && (!Number.isInteger(order) || order < 0))
      throw new BadRequestException("ক্যাটাগরির ক্রম সঠিক সংখ্যা হতে হবে");
    return {
      nameBn: dto.nameBn, nameEn: dto.nameEn,
      description: dto.description ?? null,
      parentKey: dto.parentKey || null,
      icon: dto.icon || null,
      ...(order !== undefined ? { order } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive === "true" } : {}),
      ...(image ? { imageUrl: uploadedFileUrl(this.config, image) } : {}),
    };
  }

  async createCategory(
    admin: AuthenticatedUser, dto: AdminCategoryDto, image?: Express.Multer.File,
  ) {
    await this.access.ensureSeeded();
    assertImageSizes([image ? [image] : undefined]);
    if (dto.parentKey) {
      const parent = await this.categories.findOne({ where: { key: dto.parentKey } });
      if (!parent) throw new BadRequestException(`মূল ক্যাটাগরি পাওয়া যায়নি: ${dto.parentKey}`);
    }
    const existing = await this.categories.findOne({ where: { key: dto.key }, paranoid: false });
    if (existing && !existing.get("deletedAt"))
      throw new ConflictException(`এই key দিয়ে ক্যাটাগরি আগেই আছে: ${dto.key}`);
    const patch = { key: dto.key, order: 0, isActive: true, ...this.categoryPatch(dto, image) };
    const row = existing
      ? await existing.restore().then(() => existing.update(patch as never)).then(() => existing)
      : await this.categories.create(patch as never);
    await this.access.audit(admin, "category.create", "category", row.key, null, { nameBn: row.nameBn });
    return shapeCategory(row, (await this.categoryCounts()).get(row.key));
  }

  async updateCategory(
    admin: AuthenticatedUser, key: string, dto: AdminCategoryDto, image?: Express.Multer.File,
  ) {
    const row = await this.categories.findOne({ where: { key }, paranoid: false });
    if (!row) throw new NotFoundException("ক্যাটাগরি পাওয়া যায়নি");
    assertImageSizes([image ? [image] : undefined]);
    if (dto.parentKey && dto.parentKey !== key) {
      const parent = await this.categories.findOne({ where: { key: dto.parentKey } });
      if (!parent) throw new BadRequestException(`মূল ক্যাটাগরি পাওয়া যায়নি: ${dto.parentKey}`);
    }
    if (row.get("deletedAt")) await row.restore();
    await row.update(this.categoryPatch(dto, image) as never);
    await this.access.audit(admin, "category.update", "category", key, null, { nameBn: row.nameBn });
    return shapeCategory(row, (await this.categoryCounts()).get(row.key));
  }

  async deleteCategory(admin: AuthenticatedUser, key: string) {
    const row = await this.categories.findOne({ where: { key } });
    if (!row) throw new NotFoundException("ক্যাটাগরি পাওয়া যায়নি");
    const counts = (await this.categoryCounts()).get(key);
    const used = (counts?.productCount ?? 0) + (counts?.businessCount ?? 0);
    if (used > 0)
      throw new ConflictException(
        `এই ক্যাটাগরি ${used}টি পণ্য/ব্যবসায় ব্যবহৃত হচ্ছে, তাই মুছে ফেলা যাবে না। আগে সেগুলোর ক্যাটাগরি বদলান।`,
      );
    await row.destroy();
    await this.access.audit(admin, "category.delete", "category", key, { nameBn: row.nameBn }, null);
    return shapeCategory(row, counts);
  }

  async restoreCategory(admin: AuthenticatedUser, key: string) {
    const row = await this.categories.findOne({ where: { key }, paranoid: false });
    if (!row) throw new NotFoundException("ক্যাটাগরি পাওয়া যায়নি");
    if (row.get("deletedAt")) await row.restore();
    await row.update({ isActive: true } as never);
    await this.access.audit(admin, "category.restore", "category", key, null, { nameBn: row.nameBn });
    return shapeCategory(row, (await this.categoryCounts()).get(row.key));
  }
}

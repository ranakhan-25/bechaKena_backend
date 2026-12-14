import { BadRequestException, Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import {
  BUILT_IN_ROLES, CATEGORY_CATALOGUE, DEFAULT_MENUS_BY_ROLE,
  DEFAULT_PERMISSIONS_BY_ROLE, PERMISSION_CATALOGUE, SIDEBAR_MENU_CATALOGUE,
} from "../../common/constants/catalogue";
import { Role } from "../../common/constants/roles";
import { AuditLog } from "../../database/models/audit-log.model";
import { Category } from "../../database/models/category.model";
import { Notification } from "../../database/models/notification.model";
import { PermissionRecord } from "../../database/models/permission.model";
import { RoleRecord } from "../../database/models/role.model";
import { SidebarMenuRecord } from "../../database/models/sidebar-menu.model";
import { User } from "../../database/models/user.model";

/**
 * Dynamic roles / permissions / sidebar menus (user rules,
 * 2026-12-13/14) — ONE unified system: the role sets the default
 * permission + menu ticks, a per-user tick override wins for that
 * user, admin holds everything. Also owns idempotent seeding of
 * the catalogue defaults and the audit-log writer.
 *
 * Seeding inserts ONLY missing keys (checked including
 * soft-deleted rows), so admin edits/deletes are never
 * overwritten or resurrected, and re-running is always safe.
 */
@Injectable()
export class AccessService implements OnModuleInit {
  private readonly logger = new Logger(AccessService.name);
  private seedPromise: Promise<void> | null = null;
  private seeded = false;
  private roleCache = new Map<string, { permissions: string[]; menus: string[] } | null>();

  constructor(
    @InjectModel(RoleRecord) private readonly roles: typeof RoleRecord,
    @InjectModel(PermissionRecord) private readonly permissions: typeof PermissionRecord,
    @InjectModel(SidebarMenuRecord) private readonly menus: typeof SidebarMenuRecord,
    @InjectModel(Category) private readonly categories: typeof Category,
    @InjectModel(AuditLog) private readonly auditLogs: typeof AuditLog,
    @InjectModel(Notification) private readonly notifications: typeof Notification,
    @InjectModel(User) private readonly users: typeof User,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.ensureSeeded();
    } catch {
      this.logger.warn("Seed deferred — database not reachable yet; will seed on first request");
    }
  }

  ensureSeeded(): Promise<void> {
    if (this.seeded) return Promise.resolve();
    this.seedPromise ??= this.seed()
      .then(() => { this.seeded = true; })
      .finally(() => { this.seedPromise = null; });
    return this.seedPromise;
  }

  private async seed(): Promise<void> {
    for (const p of PERMISSION_CATALOGUE) {
      const existing = await this.permissions.findOne({ where: { key: p.key }, paranoid: false });
      if (!existing) await this.permissions.create({ ...p, isBuiltIn: true } as never);
    }
    for (const m of SIDEBAR_MENU_CATALOGUE) {
      const existing = await this.menus.findOne({ where: { key: m.key }, paranoid: false });
      if (!existing) await this.menus.create({ ...m, isActive: true } as never);
    }
    for (const r of BUILT_IN_ROLES) {
      const existing = await this.roles.findOne({ where: { key: r.key }, paranoid: false });
      if (!existing) {
        await this.roles.create({
          ...r, isBuiltIn: true,
          permissions: DEFAULT_PERMISSIONS_BY_ROLE[r.key] ?? [],
          menus: DEFAULT_MENUS_BY_ROLE[r.key] ?? [],
        } as never);
      }
    }
    for (const c of CATEGORY_CATALOGUE) {
      const existing = await this.categories.findOne({ where: { key: c.key }, paranoid: false });
      if (!existing) await this.categories.create({ ...c, isActive: true } as never);
    }
    this.roleCache.clear();
    this.logger.log("Catalogue seed checked (permissions, roles, sidebar menus, categories)");
  }

  invalidateRoleCache(): void {
    this.roleCache.clear();
  }

  async roleDefaults(roleKey: string): Promise<{ permissions: string[]; menus: string[] } | null> {
    if (this.roleCache.has(roleKey)) return this.roleCache.get(roleKey) ?? null;
    await this.ensureSeeded().catch(() => undefined);
    const role = await this.roles.findOne({ where: { key: roleKey } });
    const value = role
      ? { permissions: role.permissions ?? [], menus: role.menus ?? [] }
      : DEFAULT_PERMISSIONS_BY_ROLE[roleKey] || DEFAULT_MENUS_BY_ROLE[roleKey]
        ? {
            permissions: DEFAULT_PERMISSIONS_BY_ROLE[roleKey] ?? [],
            menus: DEFAULT_MENUS_BY_ROLE[roleKey] ?? [],
          }
        : null;
    this.roleCache.set(roleKey, value);
    return value;
  }

  /** Effective permission keys for a user (admin = everything). */
  async effectivePermissions(user: User): Promise<string[]> {
    if (user.role === Role.ADMIN) {
      await this.ensureSeeded().catch(() => undefined);
      const all = await this.permissions.findAll({ attributes: ["key"] }).catch(() => []);
      return all.length ? all.map((p) => p.key) : PERMISSION_CATALOGUE.map((p) => p.key);
    }
    if (user.permissions != null) return [...user.permissions];
    return [...((await this.roleDefaults(user.role))?.permissions ?? [])];
  }

  /** Effective sidebar menu keys for a user, in tick order. */
  async effectiveMenus(user: User): Promise<string[]> {
    if (user.menus != null) return [...user.menus];
    return [...((await this.roleDefaults(user.role))?.menus ?? [])];
  }

  /** Sidebar menu rows for the logged-in user (active, tick order). */
  async sidebarMenusFor(user: User) {
    await this.ensureSeeded();
    const keys = await this.effectiveMenus(user);
    const rows = await this.menus.findAll({ where: { isActive: true } });
    const byKey = new Map(rows.map((r) => [r.key, r]));
    return keys
      .map((key) => byKey.get(key))
      .filter((r): r is SidebarMenuRecord => Boolean(r))
      .map((r) => ({
        key: r.key, labelBn: r.labelBn, labelEn: r.labelEn,
        icon: r.icon, route: r.route, order: r.order, isActive: r.isActive,
      }));
  }

  /** Validate tick selections against live permission/menu keys. */
  async assertValidTicks(permissions?: string[], menus?: string[]): Promise<void> {
    await this.ensureSeeded();
    if (permissions?.length) {
      const rows = await this.permissions.findAll({ attributes: ["key"] });
      const known = new Set(rows.map((r) => r.key));
      const unknown = permissions.filter((p) => !known.has(p));
      if (unknown.length)
        throw new BadRequestException(`অজানা পারমিশন: ${unknown.join(", ")}`);
    }
    if (menus?.length) {
      const rows = await this.menus.findAll({ attributes: ["key"] });
      const known = new Set(rows.map((r) => r.key));
      const unknown = menus.filter((m) => !known.has(m));
      if (unknown.length)
        throw new BadRequestException(`অজানা সাইডবার মেনু: ${unknown.join(", ")}`);
    }
  }

  async assertRoleExists(roleKey: string): Promise<void> {
    await this.ensureSeeded();
    const role = await this.roles.findOne({ where: { key: roleKey } });
    if (!role) throw new BadRequestException(`এই রোলটি নেই: ${roleKey}`);
  }

  async audit(
    actor: { id: string; role: string } | null,
    action: string, targetType: string, targetId: string | null,
    before?: Record<string, unknown> | null,
    after?: Record<string, unknown> | null,
    metadata?: Record<string, unknown> | null,
  ): Promise<void> {
    await this.auditLogs.create({
      actorId: actor?.id ?? null, actorRole: actor?.role ?? null,
      action, targetType, targetId,
      before: before ?? null, after: after ?? null, metadata: metadata ?? null,
    } as never).catch(() => undefined);
  }

  async notify(
    userId: string, type: string, title: string, body: string,
    href?: string, metadata?: Record<string, unknown>,
  ): Promise<void> {
    await this.notifications.create({
      userId, type, title, body, href: href ?? null, metadata: metadata ?? null,
    } as never).catch(() => undefined);
  }

  /** Notify every active admin (bell + notifications page). */
  async notifyAdmins(
    type: string, title: string, body: string,
    href?: string, metadata?: Record<string, unknown>,
  ): Promise<void> {
    const admins = await this.users.findAll({ where: { role: Role.ADMIN, status: "active" } });
    for (const admin of admins) await this.notify(admin.id, type, title, body, href, metadata);
  }
}

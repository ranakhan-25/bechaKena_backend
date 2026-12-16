import { BadRequestException, Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectModel } from "@nestjs/sequelize";
import * as nodemailer from "nodemailer";
import type { Env } from "../../config/env.schema";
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

/** Nested sidebar menu node returned by GET /sidebar-menus. */
export interface SidebarMenuNode {
  key: string; labelBn: string; labelEn: string; icon: string;
  route: string | null; order: number; isActive: boolean;
  parentKey: string | null; targetModule: string; visibility: string;
  children: SidebarMenuNode[];
}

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
 * The one repair: a built-in role whose menu/permission tick
 * list is completely empty gets its defaults filled, so every
 * role already has default menus on existing databases too.
 */
@Injectable()
export class AccessService implements OnModuleInit {
  private readonly logger = new Logger(AccessService.name);
  private seedPromise: Promise<void> | null = null;
  private seeded = false;
  private roleCache = new Map<string, { permissions: string[]; menus: string[] } | null>();

  constructor(
    private readonly config: ConfigService<Env, true>,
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

  /**
   * Force one insert-missing-only catalogue pass (admin "Sync from
   * Modules", 2026-12-14): new seed permissions/menus/roles/
   * categories are inserted, admin edits and soft-deleted rows are
   * never overwritten or resurrected.
   */
  async syncCatalogue(): Promise<void> {
    if (this.seedPromise) await this.seedPromise.catch(() => undefined);
    await this.seed();
    this.seeded = true;
  }

  private async seed(): Promise<void> {
    for (const p of PERMISSION_CATALOGUE) {
      const existing = await this.permissions.findOne({ where: { key: p.key }, paranoid: false });
      if (!existing) await this.permissions.create({ ...p, isBuiltIn: true } as never);
    }
    for (const m of SIDEBAR_MENU_CATALOGUE) {
      const existing = await this.menus.findOne({ where: { key: m.key }, paranoid: false });
      if (!existing) await this.menus.create({ ...m, isActive: true } as never);
      // Repair the one known wrong seed route (subscriptionPlans
      // pointed at /dashboard/subscription-plans, which is not a
      // section, so the sidebar link bounced to /dashboard).
      // Admin-edited routes and soft-deleted rows are untouched.
      else if (
        m.key === "subscriptionPlans" &&
        existing.route === "/dashboard/subscription-plans" &&
        !existing.get("deletedAt")
      )
        await existing.update({ route: m.route } as never);
    }
    // Admin settings route fix (user, 2026-12-14): admin's
    // settings menu is now adminSettings (/dashboard/adminSettings),
    // not plain settings (/settings, other roles). Existing DBs:
    // swap the tick in the ADMIN role and in admin users' per-user
    // overrides. A soft-deleted adminSettings menu row is NOT
    // resurrected (seed above inserts missing keys only, checked
    // including soft-deleted rows); the tick then simply renders
    // nothing until admin restores it.
    const adminRole = await this.roles.findOne({ where: { key: "ADMIN" } });
    if (adminRole?.menus?.includes("settings")) {
      const next = [...new Set(adminRole.menus.map((k) => (k === "settings" ? "adminSettings" : k)))];
      await adminRole.update({ menus: next } as never);
    }
    const adminUsers = await this.users.findAll({ where: { role: "ADMIN" } });
    for (const u of adminUsers) {
      if (u.menus?.includes("settings")) {
        const next = [...new Set(u.menus.map((k) => (k === "settings" ? "adminSettings" : k)))];
        await u.update({ menus: next } as never);
      }
    }
    // Settings admin-only cleanup (user rule, 2026-12-16): strip
    // settings permissions/menus from every non-admin role + user
    // already in the database, and retire the plain settings menu.
    const allRoles = await this.roles.findAll();
    for (const r of allRoles) {
      if (r.key === "ADMIN") continue;
      const perms = (r.permissions ?? []).filter(
        (x) => !AccessService.SETTINGS_PERMISSIONS.includes(x));
      const menus = (r.menus ?? []).filter(
        (x) => !AccessService.SETTINGS_MENUS.includes(x));
      if (perms.length !== (r.permissions ?? []).length ||
          menus.length !== (r.menus ?? []).length)
        await r.update({ permissions: perms, menus } as never);
    }
    const nonAdminUsers = await this.users.findAll();
    for (const u of nonAdminUsers) {
      if (u.role === "ADMIN") continue;
      const patch: Record<string, string[]> = {};
      if (u.permissions?.some((x) => AccessService.SETTINGS_PERMISSIONS.includes(x)))
        patch.permissions = u.permissions.filter(
          (x) => !AccessService.SETTINGS_PERMISSIONS.includes(x));
      if (u.menus?.some((x) => AccessService.SETTINGS_MENUS.includes(x)))
        patch.menus = u.menus.filter(
          (x) => !AccessService.SETTINGS_MENUS.includes(x));
      if (Object.keys(patch).length) await u.update(patch as never);
    }
    const settingsMenu = await this.menus.findOne({ where: { key: "settings" } });
    if (settingsMenu) await settingsMenu.destroy();
    const adminSettingsMenu = await this.menus.findOne(
      { where: { key: "adminSettings" } });
    if (adminSettingsMenu &&
        (adminSettingsMenu.visibility !== "ADMIN" ||
         adminSettingsMenu.targetModule !== "admin"))
      await adminSettingsMenu.update(
        { visibility: "ADMIN", targetModule: "admin" } as never);
    for (const r of BUILT_IN_ROLES) {
      const existing = await this.roles.findOne({ where: { key: r.key }, paranoid: false });
      if (!existing) {
        await this.roles.create({
          ...r, isBuiltIn: true,
          permissions: DEFAULT_PERMISSIONS_BY_ROLE[r.key] ?? [],
          menus: DEFAULT_MENUS_BY_ROLE[r.key] ?? [],
        } as never);
      } else if (!existing.get("deletedAt")) {
        // Existing DBs (user rule, 2026-12-14): every built-in role
        // must already have its default menus/permissions. Fill a
        // tick list ONLY when it is completely empty (role created
        // before defaults existed); a partial list is admin's own
        // update and is never touched, so admin can freely
        // add/remove/reorder defaults and restart/Sync keeps it.
        const patch: Record<string, string[]> = {};
        if (!existing.menus?.length && DEFAULT_MENUS_BY_ROLE[r.key]?.length)
          patch.menus = DEFAULT_MENUS_BY_ROLE[r.key];
        if (!existing.permissions?.length && DEFAULT_PERMISSIONS_BY_ROLE[r.key]?.length)
          patch.permissions = DEFAULT_PERMISSIONS_BY_ROLE[r.key];
        if (Object.keys(patch).length) await existing.update(patch as never);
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

  /**
   * Settings is strictly ADMIN-only (user rule, 2026-12-16):
   * settings.view/settings.update and the settings/adminSettings
   * menus can never be effective for a non-admin, even if an old
   * database row or a tick still contains them.
   */
  static readonly SETTINGS_PERMISSIONS = ["settings.view", "settings.update"];
  static readonly SETTINGS_MENUS = ["settings", "adminSettings"];

  /** Effective permission keys for a user (admin = everything). */
  async effectivePermissions(user: User): Promise<string[]> {
    if (user.role === Role.ADMIN) {
      await this.ensureSeeded().catch(() => undefined);
      const all = await this.permissions.findAll({ attributes: ["key"] }).catch(() => []);
      return all.length ? all.map((p) => p.key) : PERMISSION_CATALOGUE.map((p) => p.key);
    }
    const raw = user.permissions != null
      ? [...user.permissions]
      : [...((await this.roleDefaults(user.role))?.permissions ?? [])];
    return raw.filter((p) => !AccessService.SETTINGS_PERMISSIONS.includes(p));
  }

  /** Effective sidebar menu keys for a user, in tick order. */
  async effectiveMenus(user: User): Promise<string[]> {
    const raw = user.menus != null
      ? [...user.menus]
      : [...((await this.roleDefaults(user.role))?.menus ?? [])];
    return user.role === Role.ADMIN
      ? raw
      : raw.filter((m) => !AccessService.SETTINGS_MENUS.includes(m));
  }

  /**
   * Nested sidebar tree for the logged-in user (2026-12-14):
   * ticked menus (role default / per-user override) UNION their
   * ancestors, so a ticked child always shows under its group.
   * Only active menus; visibility "all" or the user's own role
   * (ADMIN sees everything). An excluded/inactive ancestor drops
   * out and its included children are promoted to the nearest
   * included ancestor (or root). Flat data keeps the previous
   * tick order at root level; nested siblings sort by order,
   * then tick order.
   */
  async sidebarMenusFor(user: User) {
    await this.ensureSeeded();
    const ticked = [...new Set(await this.effectiveMenus(user))].filter(
      (key) => user.role === Role.ADMIN || !AccessService.SETTINGS_MENUS.includes(key),
    );
    const rows = await this.menus.findAll();
    // Admin sees every admin-target menu even on existing DBs where
    // the role tick list predates a newly seeded menu (e.g.
    // subscriptionPlans) — unless a per-user override was set.
    if (user.role === Role.ADMIN && user.menus == null) {
      const missing = rows
        .filter((r) => (r.targetModule === "admin" || r.visibility === Role.ADMIN) && !ticked.includes(r.key))
        .sort((a, b) => a.order - b.order)
        .map((r) => r.key);
      const at = ticked.indexOf("adminSettings");
      if (at >= 0) ticked.splice(at, 0, ...missing);
      else ticked.push(...missing);
    }
    const tickIndex = new Map(ticked.map((k, i) => [k, i]));
    const byKey = new Map(rows.map((r) => [r.key, r]));
    const visible = (r: SidebarMenuRecord) =>
      !r.visibility || r.visibility === "all" ||
      r.visibility === user.role || user.role === Role.ADMIN;
    const includable = (r?: SidebarMenuRecord): r is SidebarMenuRecord =>
      Boolean(r && r.isActive && visible(r));

    const included = new Set<string>();
    for (const key of ticked) {
      const row = byKey.get(key);
      if (!includable(row)) continue;
      included.add(key);
      // Walk ancestors (cycle-safe); excluded ones are skipped
      // here and children get promoted past them below.
      const seen = new Set<string>([key]);
      let parentKey = row.parentKey ?? null;
      while (parentKey && !seen.has(parentKey)) {
        seen.add(parentKey);
        const parent = byKey.get(parentKey);
        if (!parent) break;
        if (includable(parent)) included.add(parent.key);
        parentKey = parent.parentKey ?? null;
      }
    }

    const nodes = new Map<string, SidebarMenuNode>();
    for (const key of included) {
      const r = byKey.get(key)!;
      nodes.set(key, {
        key: r.key, labelBn: r.labelBn, labelEn: r.labelEn, icon: r.icon,
        route: r.route ?? null, order: r.order, isActive: r.isActive,
        parentKey: r.parentKey ?? null,
        targetModule: r.targetModule ?? "all",
        visibility: r.visibility ?? "all",
        children: [],
      });
    }
    const roots: SidebarMenuNode[] = [];
    for (const node of nodes.values()) {
      // Nearest included ancestor (promotion past excluded ones).
      const seen = new Set<string>([node.key]);
      let parentKey = node.parentKey;
      let parent: SidebarMenuNode | undefined;
      while (parentKey && !seen.has(parentKey)) {
        seen.add(parentKey);
        parent = nodes.get(parentKey);
        if (parent) break;
        parentKey = byKey.get(parentKey)?.parentKey ?? null;
      }
      node.parentKey = parent ? parent.key : null;
      if (parent) parent.children.push(node);
      else roots.push(node);
    }
    const tickOf = (n: SidebarMenuNode): number =>
      tickIndex.get(n.key) ??
      Math.min(...n.children.map(tickOf), Number.POSITIVE_INFINITY);
    const sortChildren = (list: SidebarMenuNode[]) => {
      list.sort((a, b) =>
        a.order - b.order ||
        (tickIndex.get(a.key) ?? Number.POSITIVE_INFINITY) -
          (tickIndex.get(b.key) ?? Number.POSITIVE_INFINITY));
      for (const n of list) sortChildren(n.children);
    };
    for (const root of roots) sortChildren(root.children);
    // Roots keep tick order (flat menus render exactly as before).
    roots.sort((a, b) => tickOf(a) - tickOf(b) || a.order - b.order);
    return roots;
  }

  /** Validate tick selections against live permission/menu keys. */
  async assertValidTicks(
    permissions?: string[], menus?: string[], targetRole?: string,
  ): Promise<void> {
    await this.ensureSeeded();
    // Settings ticks can never be assigned to a non-admin role/user
    // (user rule, 2026-12-16) — blocked server-side even for admin.
    if (targetRole !== Role.ADMIN) {
      const badPerms = (permissions ?? []).filter((p) =>
        AccessService.SETTINGS_PERMISSIONS.includes(p));
      const badMenus = (menus ?? []).filter((m) =>
        AccessService.SETTINGS_MENUS.includes(m));
      if (badPerms.length || badMenus.length)
        throw new BadRequestException(
          "সেটিংস শুধু admin-এর — অন্য role/user-কে settings permission/menu দেওয়া যাবে না");
    }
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

  /**
   * Notify every active admin (bell + notifications page), plus
   * active users holding the given per-user permission tick.
   * Notifications are personal: each recipient gets their OWN row
   * under their own account UUID (role account), nobody sees
   * another person's notifications.
   */
  async notifyAdmins(
    type: string, title: string, body: string,
    href?: string, metadata?: Record<string, unknown>, permission?: string,
  ): Promise<void> {
    const admins = await this.users.findAll({ where: { role: Role.ADMIN, status: "active" } });
    const recipients = new Map(admins.map((a) => [a.id, a]));
    if (permission) {
      const holders = await this.users.findAll({ where: { status: "active" } });
      for (const holder of holders)
        if (holder.permissions?.includes(permission)) recipients.set(holder.id, holder);
    }
    for (const recipient of recipients.values())
      await this.notify(recipient.id, type, title, body, href, metadata);
    // Nodemailer email to admins for new business/market/product
    // (user rule, 2026-12-16) — background, never blocks create.
    if (["business_approval", "market_request", "product_pending_publish"].includes(type))
      void this.emailAdmins(admins.map((a) => a.email), title, body, href);
  }

  /** Background admin email; honest log when SMTP not configured. */
  async emailAdmins(
    adminEmails: string[], title: string, body: string, href?: string,
  ): Promise<void> {
    try {
      const host = this.config.get("MAIL_HOST", { infer: true });
      const user = this.config.get("MAIL_USER", { infer: true });
      const pass = this.config.get("MAIL_PASSWORD", { infer: true });
      if (!host || !user || !pass) {
        this.logger.warn(
          "Admin email not sent: MAIL_HOST/MAIL_USER/MAIL_PASSWORD not configured in .env",
        );
        return;
      }
      const extra = this.config.get("ADMIN_NOTIFICATION_EMAIL", { infer: true });
      const to = [...new Set([...adminEmails, ...(extra ? [extra] : [])])].filter(Boolean);
      if (!to.length) {
        this.logger.warn("Admin email not sent: no admin email address found");
        return;
      }
      const frontend = this.config.get("FRONTEND_URL", { infer: true });
      const link = href ? `${frontend.replace(/\/$/, "")}${href}` : frontend;
      const transporter = nodemailer.createTransport({
        host,
        port: this.config.get("MAIL_PORT", { infer: true }),
        secure: this.config.get("MAIL_PORT", { infer: true }) === 465,
        auth: { user, pass },
      });
      await transporter.sendMail({
        from: this.config.get("MAIL_FROM", { infer: true }) || user,
        to,
        subject: `[বেচাকেনা] ${title}`,
        text: `${title}\n\n${body}\n\nসময়: ${new Date().toLocaleString("bn-BD")}\nঅনুমোদনের page: ${link}`,
        html: `<div style="font-family:sans-serif"><h2>${title}</h2><p>${body}</p>`
          + `<p>সময়: ${new Date().toLocaleString("bn-BD")}</p>`
          + `<p><a href="${link}">Admin dashboard-এ অনুমোদন করুন</a></p></div>`,
      });
      this.logger.log(`Admin email sent to ${to.join(", ")}: ${title}`);
    } catch (error) {
      this.logger.error(
        `Admin email failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}

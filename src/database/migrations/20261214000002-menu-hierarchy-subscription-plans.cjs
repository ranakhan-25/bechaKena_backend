/**
 * Menu hierarchy + subscription plans (user rules, 2026-12-14):
 * sidebar_menus gains parent_key (nesting; null = root),
 * target_module (which dashboard: all/admin/business/customer/
 * employee) and visibility (role key or "all"); route becomes
 * nullable (null = parent group header). Existing seed menus are
 * backfilled with their target_module/visibility. New
 * subscription_plans table (admin-managed, bn/en, display ticks
 * for packages page / landing) — no dummy plans are seeded;
 * the new menu + subscription.* permissions are inserted
 * idempotently by AccessService seed/sync.
 */
module.exports = {
  async up(q, S) {
    const ts = {
      created_at: { type: S.DATE, allowNull: false, defaultValue: S.fn("NOW") },
      updated_at: { type: S.DATE, allowNull: false, defaultValue: S.fn("NOW") },
      deleted_at: { type: S.DATE, allowNull: true },
    };

    // ---- sidebar_menus: hierarchy + module/visibility ----
    await q.addColumn("sidebar_menus", "parent_key", { type: S.STRING, allowNull: true });
    await q.addColumn("sidebar_menus", "target_module", {
      type: S.STRING, allowNull: false, defaultValue: "all",
    });
    await q.addColumn("sidebar_menus", "visibility", {
      type: S.STRING, allowNull: false, defaultValue: "all",
    });
    await q.changeColumn("sidebar_menus", "route", { type: S.STRING, allowNull: true });

    // Backfill known seed menus (admin edits to other fields stay).
    const backfill = [
      ["admin", "ADMIN", ["businesses", "users", "rolesPermissions", "categories", "markets", "disputes", "subscriptionPlans"]],
      ["business", "all", ["stock", "sales", "expenses", "customerLedger", "creditors", "employees"]],
      ["customer", "all", ["myAccount"]],
      ["employee", "all", ["ledger", "mySalary"]],
      ["all", "all", ["dashboard", "products", "orders", "settings"]],
    ];
    for (const [targetModule, visibility, keys] of backfill) {
      await q.sequelize.query(
        `UPDATE "sidebar_menus" SET "target_module" = :targetModule, "visibility" = :visibility WHERE "key" IN (:keys)`,
        { replacements: { targetModule, visibility, keys } },
      );
    }

    // ---- subscription plans ----
    await q.createTable("subscription_plans", {
      id: { type: S.UUID, defaultValue: S.UUIDV4, primaryKey: true },
      name_bn: { type: S.STRING, allowNull: false },
      name_en: { type: S.STRING, allowNull: false },
      description_bn: { type: S.TEXT, allowNull: true },
      description_en: { type: S.TEXT, allowNull: true },
      price_bdt: { type: S.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
      duration_value: { type: S.INTEGER, allowNull: false, defaultValue: 1 },
      duration_unit: { type: S.STRING, allowNull: false, defaultValue: "months" },
      features_bn: { type: S.JSONB, allowNull: false, defaultValue: [] },
      features_en: { type: S.JSONB, allowNull: false, defaultValue: [] },
      is_active: { type: S.BOOLEAN, allowNull: false, defaultValue: true },
      is_highlighted: { type: S.BOOLEAN, allowNull: false, defaultValue: false },
      show_on_packages_page: { type: S.BOOLEAN, allowNull: false, defaultValue: true },
      show_on_landing: { type: S.BOOLEAN, allowNull: false, defaultValue: false },
      order: { type: S.INTEGER, allowNull: false, defaultValue: 0 },
      creator_id: { type: S.UUID, allowNull: true },
      ...ts,
    });
  },
  async down(q, S) {
    await q.dropTable("subscription_plans");
    // Group headers have no route; give them "" so route can be NOT NULL again.
    await q.sequelize.query(`UPDATE "sidebar_menus" SET "route" = '' WHERE "route" IS NULL`);
    await q.changeColumn("sidebar_menus", "route", { type: S.STRING, allowNull: false });
    for (const c of ["visibility", "target_module", "parent_key"])
      await q.removeColumn("sidebar_menus", c);
  },
};

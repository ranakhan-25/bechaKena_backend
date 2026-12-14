/**
 * Catalog + admin tables (user rules, 2026-12-14): products,
 * product_variants, markets (ব্যবসায়ী request = pending row,
 * admin approve = live), categories, roles, permissions,
 * sidebar_menus, audit_logs, contact_messages.
 * Also: users.role/status become VARCHAR (dynamic roles +
 * banned/pending statuses), users gain per-user permission/menu
 * tick overrides + created_by; businesses gain status/market/
 * creator/decision fields and one owner may hold several
 * businesses (owner_id unique dropped).
 * Seed rows (78 permissions, role/menu/category defaults) are
 * inserted idempotently by AccessService on boot — admin edits
 * are never overwritten.
 */
module.exports = {
  async up(q, S) {
    const id = { type: S.UUID, defaultValue: S.UUIDV4, primaryKey: true };
    const ts = {
      created_at: { type: S.DATE, allowNull: false, defaultValue: S.fn("NOW") },
      updated_at: { type: S.DATE, allowNull: false, defaultValue: S.fn("NOW") },
      deleted_at: { type: S.DATE, allowNull: true },
    };

    // ---- users: dynamic roles + statuses + tick overrides ----
    await q.sequelize.query(`ALTER TABLE "users" ALTER COLUMN "role" TYPE VARCHAR(64) USING "role"::text`);
    await q.sequelize.query(`ALTER TABLE "users" ALTER COLUMN "status" DROP DEFAULT`);
    await q.sequelize.query(`ALTER TABLE "users" ALTER COLUMN "status" TYPE VARCHAR(32) USING "status"::text`);
    await q.sequelize.query(`ALTER TABLE "users" ALTER COLUMN "status" SET DEFAULT 'active'`);
    await q.sequelize.query(`DROP TYPE IF EXISTS "enum_users_role"`);
    await q.sequelize.query(`DROP TYPE IF EXISTS "enum_users_status"`);
    await q.addColumn("users", "permissions", { type: S.JSONB, allowNull: true });
    await q.addColumn("users", "menus", { type: S.JSONB, allowNull: true });
    await q.addColumn("users", "created_by", { type: S.UUID, allowNull: true });

    // ---- businesses: status/market/creator, several per owner ----
    await q.sequelize.query(`ALTER TABLE "businesses" DROP CONSTRAINT IF EXISTS "businesses_owner_id_key"`);
    await q.changeColumn("businesses", "owner_id", { type: S.UUID, allowNull: true });
    await q.addColumn("businesses", "status", { type: S.STRING, allowNull: false, defaultValue: "approved" });
    await q.addColumn("businesses", "market_id", { type: S.UUID, allowNull: true });
    await q.addColumn("businesses", "creator_id", { type: S.UUID, allowNull: true });
    await q.addColumn("businesses", "creator_role", { type: S.STRING, allowNull: true });
    await q.addColumn("businesses", "decided_by", { type: S.UUID, allowNull: true });
    await q.addColumn("businesses", "decided_at", { type: S.DATE, allowNull: true });
    await q.sequelize.query(`UPDATE "businesses" SET "creator_id" = "owner_id", "creator_role" = 'SHOPKEEPER' WHERE "creator_id" IS NULL`);

    // ---- markets ----
    await q.createTable("markets", {
      id,
      name: { type: S.STRING, allowNull: false },
      location: { type: S.STRING, allowNull: false },
      description: { type: S.TEXT, allowNull: false, defaultValue: "" },
      contact_phone: { type: S.STRING, allowNull: true },
      image_url: { type: S.STRING, allowNull: true },
      status: { type: S.STRING, allowNull: false, defaultValue: "pending" },
      source: { type: S.STRING, allowNull: false, defaultValue: "request" },
      creator_id: { type: S.UUID, allowNull: true },
      creator_role: { type: S.STRING, allowNull: true },
      business_id: { type: S.UUID, allowNull: true },
      requested_at: { type: S.DATE, allowNull: true },
      decided_by: { type: S.UUID, allowNull: true },
      decided_at: { type: S.DATE, allowNull: true },
      ...ts,
    });

    // ---- products + variants ----
    await q.createTable("products", {
      id,
      business_id: { type: S.UUID, allowNull: true },
      owner_id: { type: S.UUID, allowNull: true },
      creator_id: { type: S.UUID, allowNull: true },
      creator_role: { type: S.STRING, allowNull: true },
      name: { type: S.STRING, allowNull: false },
      category: { type: S.STRING, allowNull: false },
      description: { type: S.TEXT, allowNull: false, defaultValue: "" },
      retail_price: { type: S.DECIMAL(14, 2), allowNull: false },
      wholesale_price: { type: S.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
      stock_quantity: { type: S.INTEGER, allowNull: false, defaultValue: 0 },
      images: { type: S.JSONB, allowNull: false, defaultValue: [] },
      status: { type: S.STRING, allowNull: false, defaultValue: "active" },
      decided_by: { type: S.UUID, allowNull: true },
      decided_at: { type: S.DATE, allowNull: true },
      ...ts,
    });
    await q.createTable("product_variants", {
      id,
      product_id: { type: S.UUID, allowNull: false, references: { model: "products", key: "id" } },
      size: { type: S.STRING, allowNull: true },
      colour: { type: S.STRING, allowNull: true },
      stock_quantity: { type: S.INTEGER, allowNull: true },
      ...ts,
    });

    // ---- categories / roles / permissions / sidebar menus ----
    await q.createTable("categories", {
      id,
      key: { type: S.STRING, allowNull: false, unique: true },
      name_bn: { type: S.STRING, allowNull: false },
      name_en: { type: S.STRING, allowNull: false },
      description: { type: S.TEXT, allowNull: true },
      parent_key: { type: S.STRING, allowNull: true },
      icon: { type: S.STRING, allowNull: true },
      image_url: { type: S.STRING, allowNull: true },
      order: { type: S.INTEGER, allowNull: false, defaultValue: 0 },
      is_active: { type: S.BOOLEAN, allowNull: false, defaultValue: true },
      ...ts,
    });
    await q.createTable("roles", {
      id,
      key: { type: S.STRING, allowNull: false, unique: true },
      name_bn: { type: S.STRING, allowNull: false },
      name_en: { type: S.STRING, allowNull: false },
      description: { type: S.TEXT, allowNull: true },
      is_built_in: { type: S.BOOLEAN, allowNull: false, defaultValue: false },
      permissions: { type: S.JSONB, allowNull: false, defaultValue: [] },
      menus: { type: S.JSONB, allowNull: false, defaultValue: [] },
      ...ts,
    });
    await q.createTable("permissions", {
      id,
      key: { type: S.STRING, allowNull: false, unique: true },
      name_bn: { type: S.STRING, allowNull: false },
      name_en: { type: S.STRING, allowNull: false },
      module: { type: S.STRING, allowNull: false },
      description: { type: S.TEXT, allowNull: true },
      is_built_in: { type: S.BOOLEAN, allowNull: false, defaultValue: false },
      ...ts,
    });
    await q.createTable("sidebar_menus", {
      id,
      key: { type: S.STRING, allowNull: false, unique: true },
      label_bn: { type: S.STRING, allowNull: false },
      label_en: { type: S.STRING, allowNull: false },
      icon: { type: S.STRING, allowNull: false, defaultValue: "dashboard" },
      route: { type: S.STRING, allowNull: false },
      order: { type: S.INTEGER, allowNull: false, defaultValue: 0 },
      is_active: { type: S.BOOLEAN, allowNull: false, defaultValue: true },
      ...ts,
    });

    // ---- audit log + contact messages ----
    await q.createTable("audit_logs", {
      id,
      actor_id: { type: S.UUID, allowNull: true },
      actor_role: { type: S.STRING, allowNull: true },
      action: { type: S.STRING, allowNull: false },
      target_type: { type: S.STRING, allowNull: false },
      target_id: { type: S.STRING, allowNull: true },
      before: { type: S.JSONB, allowNull: true },
      after: { type: S.JSONB, allowNull: true },
      metadata: { type: S.JSONB, allowNull: true },
      created_at: ts.created_at,
    });
    await q.createTable("contact_messages", {
      id,
      name: { type: S.STRING, allowNull: false },
      email: { type: S.STRING, allowNull: false },
      phone: { type: S.STRING, allowNull: true },
      topic: { type: S.STRING, allowNull: false },
      order_number: { type: S.STRING, allowNull: true },
      message: { type: S.TEXT, allowNull: false },
      locale: { type: S.STRING, allowNull: false, defaultValue: "bn" },
      ...ts,
    });
  },
  async down(q) {
    for (const t of ["contact_messages", "audit_logs", "sidebar_menus", "permissions", "roles", "categories", "product_variants", "products", "markets"])
      await q.dropTable(t);
    for (const c of ["decided_at", "decided_by", "creator_role", "creator_id", "market_id", "status"])
      await q.removeColumn("businesses", c);
    for (const c of ["created_by", "menus", "permissions"])
      await q.removeColumn("users", c);
    // users.role/status stay VARCHAR on rollback: dynamic-role and
    // banned rows cannot be cast back to the old enums safely.
  },
};

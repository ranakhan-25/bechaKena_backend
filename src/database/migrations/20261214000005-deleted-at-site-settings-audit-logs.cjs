/**
 * Fix (user report, 2026-12-14): global Sequelize define is
 * paranoid:true, but site_settings and audit_logs were created
 * without deleted_at, so every query on them failed with
 * column "deleted_at" does not exist (e.g. PUT
 * /admin/site-settings/logo-contact). Models now opt out of
 * paranoid; this migration also adds the column where missing
 * so existing databases are safe either way. Idempotent: safe
 * to run on a fresh DB (after 0003) and on an existing DB.
 */
module.exports = {
  async up(q, S) {
    for (const table of ["site_settings", "audit_logs"]) {
      let columns = {};
      try {
        columns = await q.describeTable(table);
      } catch {
        continue; // table not created yet (earlier migration pending)
      }
      if (!columns.deleted_at) {
        await q.addColumn(table, "deleted_at", { type: S.DATE, allowNull: true });
      }
    }
  },
  async down(q) {
    for (const table of ["site_settings", "audit_logs"]) {
      const columns = await q.describeTable(table).catch(() => ({}));
      if (columns.deleted_at) await q.removeColumn(table, "deleted_at");
    }
  },
};

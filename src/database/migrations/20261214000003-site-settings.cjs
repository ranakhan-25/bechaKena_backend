/**
 * Site settings (user rule, 2026-12-14): admin-managed landing
 * content from Admin → সেটিংস dropdown (hero, slider, category
 * section, future items one by one). One JSONB value per key;
 * public landing falls back to built-in config when unset.
 */
module.exports = {
  async up(q, S) {
    await q.createTable("site_settings", {
      id: { type: S.UUID, defaultValue: S.UUIDV4, primaryKey: true },
      key: { type: S.STRING, allowNull: false, unique: true },
      value: { type: S.JSONB, allowNull: true },
      updated_by: { type: S.UUID, allowNull: true },
      created_at: { type: S.DATE, allowNull: false, defaultValue: S.fn("NOW") },
      updated_at: { type: S.DATE, allowNull: false, defaultValue: S.fn("NOW") },
    });
  },
  async down(q) {
    await q.dropTable("site_settings");
  },
};

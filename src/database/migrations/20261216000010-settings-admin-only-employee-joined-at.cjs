"use strict";
/**
 * Settings strictly admin-only (user rule, 2026-12-16) + employee
 * joining date. Existing databases: strip settings.view /
 * settings.update permissions and settings / adminSettings menus
 * from every non-admin role and user, retire the plain "settings"
 * sidebar menu row, and pin adminSettings to ADMIN visibility.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("users", "joined_at", {
      type: Sequelize.DATEONLY,
    });
    const strip = (column, values) =>
      `COALESCE((SELECT jsonb_agg(elem) FROM jsonb_array_elements_text(${column}) AS elem WHERE elem NOT IN (${values})), '[]'::jsonb)`;
    await queryInterface.sequelize.query(
      `UPDATE roles SET
         permissions = ${strip("permissions", "'settings.view','settings.update'")},
         menus = ${strip("menus", "'settings','adminSettings'")}
       WHERE key <> 'ADMIN'`,
    );
    await queryInterface.sequelize.query(
      `UPDATE users SET
         permissions = CASE WHEN permissions IS NULL THEN NULL
           ELSE ${strip("permissions", "'settings.view','settings.update'")} END,
         staff_permissions = CASE WHEN staff_permissions IS NULL THEN NULL
           ELSE ${strip("staff_permissions", "'settings.view','settings.update'")} END,
         menus = CASE WHEN menus IS NULL THEN NULL
           ELSE ${strip("menus", "'settings','adminSettings'")} END
       WHERE role <> 'ADMIN'`,
    );
    await queryInterface.sequelize.query(
      `UPDATE sidebar_menus SET deleted_at = NOW()
       WHERE key = 'settings' AND deleted_at IS NULL`,
    );
    await queryInterface.sequelize.query(
      `UPDATE sidebar_menus SET visibility = 'ADMIN', target_module = 'admin'
       WHERE key = 'adminSettings'`,
    );
  },
  async down(queryInterface) {
    await queryInterface.removeColumn("users", "joined_at");
    // Settings ticks are not restored: settings is admin-only.
  },
};

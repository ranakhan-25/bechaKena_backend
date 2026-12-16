"use strict";

/**
 * Personal UI preferences (user rule, 2026-12-16): every logged-in
 * user picks own font/size/accent; stored per user, applied only
 * to their own UI. Admin Settings CMS stays admin-only.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("users", "ui_font", {
      type: Sequelize.STRING, allowNull: true,
    });
    await queryInterface.addColumn("users", "ui_font_size", {
      type: Sequelize.STRING, allowNull: true,
    });
    await queryInterface.addColumn("users", "ui_accent", {
      type: Sequelize.STRING, allowNull: true,
    });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn("users", "ui_accent");
    await queryInterface.removeColumn("users", "ui_font_size");
    await queryInterface.removeColumn("users", "ui_font");
  },
};

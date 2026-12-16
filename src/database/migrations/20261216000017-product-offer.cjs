"use strict";

/** Product offer (user rule, 2026-12-16): offer price + window. */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("products", "offer_price", {
      type: Sequelize.DECIMAL(14, 2), allowNull: true,
    });
    await queryInterface.addColumn("products", "offer_starts_at", {
      type: Sequelize.DATE, allowNull: true,
    });
    await queryInterface.addColumn("products", "offer_ends_at", {
      type: Sequelize.DATE, allowNull: true,
    });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn("products", "offer_ends_at");
    await queryInterface.removeColumn("products", "offer_starts_at");
    await queryInterface.removeColumn("products", "offer_price");
  },
};

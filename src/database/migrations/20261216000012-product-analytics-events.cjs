"use strict";

/**
 * Product analytics events (user rule, 2026-12-16): who viewed /
 * shared a product. user_id NULL = guest (shown as অতিথি).
 * Wishlist people already live in wishlists (user+product+date).
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("product_analytics_events", {
      id: { type: Sequelize.UUID, primaryKey: true, defaultValue: Sequelize.UUIDV4 },
      product_id: { type: Sequelize.UUID, allowNull: false },
      user_id: { type: Sequelize.UUID, allowNull: true },
      type: { type: Sequelize.STRING, allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
    });
    await queryInterface.addIndex("product_analytics_events", ["product_id", "type", "created_at"]);
    await queryInterface.addIndex("product_analytics_events", ["user_id"]);
  },
  async down(queryInterface) {
    await queryInterface.dropTable("product_analytics_events");
  },
};

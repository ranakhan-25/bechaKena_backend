"use strict";
/** Product view/share counts + wishlist (user rule, 2026-12-16). */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("products", "view_count", {
      type: Sequelize.INTEGER, allowNull: false, defaultValue: 0,
    });
    await queryInterface.addColumn("products", "share_count", {
      type: Sequelize.INTEGER, allowNull: false, defaultValue: 0,
    });
    await queryInterface.createTable("wishlists", {
      id: { type: Sequelize.UUID, primaryKey: true, defaultValue: Sequelize.UUIDV4 },
      user_id: { type: Sequelize.UUID, allowNull: false },
      product_id: { type: Sequelize.UUID, allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addConstraint("wishlists", {
      fields: ["user_id", "product_id"], type: "unique", name: "wishlists_user_product_unique",
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable("wishlists");
    await queryInterface.removeColumn("products", "share_count");
    await queryInterface.removeColumn("products", "view_count");
  },
};

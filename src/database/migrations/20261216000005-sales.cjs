"use strict";
/** Counter sales (user rule, 2026-12-16). */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("sales", {
      id: { type: Sequelize.UUID, primaryKey: true, defaultValue: Sequelize.UUIDV4 },
      seller_id: { type: Sequelize.UUID, allowNull: false },
      business_id: { type: Sequelize.UUID },
      product_id: { type: Sequelize.UUID, allowNull: false },
      product_name: { type: Sequelize.STRING, allowNull: false },
      quantity: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1 },
      unit_price: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      total_price: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      buyer_name: { type: Sequelize.STRING },
      buyer_phone: { type: Sequelize.STRING },
      payment_method: { type: Sequelize.STRING, allowNull: false, defaultValue: "cash" },
      created_by: { type: Sequelize.UUID },
      created_by_name: { type: Sequelize.STRING },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
      deleted_at: { type: Sequelize.DATE },
    });
  },
  async down(queryInterface) { await queryInterface.dropTable("sales"); },
};

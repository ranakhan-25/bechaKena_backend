"use strict";
/** Expenses (user rule, 2026-12-16). */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("expenses", {
      id: { type: Sequelize.UUID, primaryKey: true, defaultValue: Sequelize.UUIDV4 },
      seller_id: { type: Sequelize.UUID, allowNull: false },
      business_id: { type: Sequelize.UUID },
      category: { type: Sequelize.STRING, allowNull: false },
      amount: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      expense_date: { type: Sequelize.DATEONLY, allowNull: false },
      description: { type: Sequelize.TEXT },
      product_id: { type: Sequelize.UUID },
      product_name: { type: Sequelize.STRING },
      payment_method: { type: Sequelize.STRING, allowNull: false, defaultValue: "cash" },
      receipt_url: { type: Sequelize.STRING },
      created_by: { type: Sequelize.UUID },
      created_by_name: { type: Sequelize.STRING },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
      deleted_at: { type: Sequelize.DATE },
    });
  },
  async down(queryInterface) { await queryInterface.dropTable("expenses"); },
};

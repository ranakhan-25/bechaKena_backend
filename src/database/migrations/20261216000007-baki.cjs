"use strict";
/** বাকির খাতা (user rule, 2026-12-16). */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("baki_customers", {
      id: { type: Sequelize.UUID, primaryKey: true, defaultValue: Sequelize.UUIDV4 },
      seller_id: { type: Sequelize.UUID, allowNull: false },
      customer_user_id: { type: Sequelize.UUID },
      name: { type: Sequelize.STRING, allowNull: false },
      phone: { type: Sequelize.STRING },
      location: { type: Sequelize.STRING },
      image_url: { type: Sequelize.STRING },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
      deleted_at: { type: Sequelize.DATE },
    });
    await queryInterface.createTable("baki_entries", {
      id: { type: Sequelize.UUID, primaryKey: true, defaultValue: Sequelize.UUIDV4 },
      baki_customer_id: { type: Sequelize.UUID, allowNull: false },
      seller_id: { type: Sequelize.UUID, allowNull: false },
      type: { type: Sequelize.STRING, allowNull: false },
      amount: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      balance_after: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      description: { type: Sequelize.TEXT },
      flagged: { type: Sequelize.BOOLEAN, defaultValue: false },
      created_by: { type: Sequelize.UUID },
      created_at: { type: Sequelize.DATE, allowNull: false },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable("baki_entries");
    await queryInterface.dropTable("baki_customers");
  },
};

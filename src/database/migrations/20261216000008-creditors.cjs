"use strict";
/** পাওনাদার (user rule, 2026-12-16). */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("creditors", {
      id: { type: Sequelize.UUID, primaryKey: true, defaultValue: Sequelize.UUIDV4 },
      seller_id: { type: Sequelize.UUID, allowNull: false },
      name: { type: Sequelize.STRING, allowNull: false },
      phone: { type: Sequelize.STRING },
      location: { type: Sequelize.STRING },
      reason: { type: Sequelize.STRING, allowNull: false },
      description: { type: Sequelize.TEXT },
      due_date: { type: Sequelize.DATEONLY },
      settlement_date: { type: Sequelize.DATEONLY },
      attachment_url: { type: Sequelize.STRING },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
      deleted_at: { type: Sequelize.DATE },
    });
    await queryInterface.createTable("creditor_entries", {
      id: { type: Sequelize.UUID, primaryKey: true, defaultValue: Sequelize.UUIDV4 },
      creditor_id: { type: Sequelize.UUID, allowNull: false },
      seller_id: { type: Sequelize.UUID, allowNull: false },
      type: { type: Sequelize.STRING, allowNull: false },
      amount: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      balance_after: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      description: { type: Sequelize.TEXT },
      created_by: { type: Sequelize.UUID },
      created_at: { type: Sequelize.DATE, allowNull: false },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable("creditor_entries");
    await queryInterface.dropTable("creditors");
  },
};

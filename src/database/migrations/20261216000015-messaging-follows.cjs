"use strict";

/**
 * Buyer↔seller messaging + business follows (user rules,
 * 2026-12-16): conversations (customer+business+product unique),
 * messages with read receipt, business_follows (user+business
 * unique).
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("conversations", {
      id: { type: Sequelize.UUID, primaryKey: true, defaultValue: Sequelize.UUIDV4 },
      customer_id: { type: Sequelize.UUID, allowNull: false },
      business_id: { type: Sequelize.UUID, allowNull: false },
      product_id: { type: Sequelize.UUID, allowNull: false },
      seller_id: { type: Sequelize.UUID, allowNull: true },
      last_message_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
    });
    await queryInterface.addIndex("conversations",
      ["customer_id", "business_id", "product_id"], { unique: true });
    await queryInterface.addIndex("conversations", ["seller_id", "last_message_at"]);
    await queryInterface.createTable("messages", {
      id: { type: Sequelize.UUID, primaryKey: true, defaultValue: Sequelize.UUIDV4 },
      conversation_id: { type: Sequelize.UUID, allowNull: false },
      sender_id: { type: Sequelize.UUID, allowNull: false },
      sender_side: { type: Sequelize.STRING, allowNull: false },
      body: { type: Sequelize.TEXT, allowNull: false },
      read_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
    });
    await queryInterface.addIndex("messages", ["conversation_id", "created_at"]);
    await queryInterface.createTable("business_follows", {
      id: { type: Sequelize.UUID, primaryKey: true, defaultValue: Sequelize.UUIDV4 },
      user_id: { type: Sequelize.UUID, allowNull: false },
      business_id: { type: Sequelize.UUID, allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
    });
    await queryInterface.addIndex("business_follows",
      ["user_id", "business_id"], { unique: true });
    await queryInterface.addIndex("business_follows", ["business_id"]);
  },
  async down(queryInterface) {
    await queryInterface.dropTable("business_follows");
    await queryInterface.dropTable("messages");
    await queryInterface.dropTable("conversations");
  },
};

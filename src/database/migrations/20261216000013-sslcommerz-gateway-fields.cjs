"use strict";

/**
 * SSLCommerz gateway fields on orders (user decision, 2026-12-16):
 * tran_id (= order id), val_id, bank_tran_id, card_type and the
 * validated gateway status. Manual bKash/Nagad rows keep NULLs.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    for (const column of [
      "gateway_tran_id", "gateway_val_id", "gateway_bank_tran_id",
      "gateway_card_type", "gateway_status",
    ]) {
      await queryInterface.addColumn("orders", column, {
        type: Sequelize.STRING, allowNull: true,
      });
    }
  },
  async down(queryInterface) {
    for (const column of [
      "gateway_status", "gateway_card_type", "gateway_bank_tran_id",
      "gateway_val_id", "gateway_tran_id",
    ]) {
      await queryInterface.removeColumn("orders", column);
    }
  },
};

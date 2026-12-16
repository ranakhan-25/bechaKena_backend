/** Orders + business bKash/Nagad payment numbers (2026-12-16). */
module.exports = {
  async up(qi, Sequelize) {
    await qi.addColumn("businesses", "bkash_number", { type: Sequelize.STRING, allowNull: true });
    await qi.addColumn("businesses", "nagad_number", { type: Sequelize.STRING, allowNull: true });
    await qi.addColumn("product_variants", "image_url", { type: Sequelize.STRING, allowNull: true });
    await qi.createTable("orders", {
      id: { type: Sequelize.UUID, primaryKey: true },
      customer_id: { type: Sequelize.UUID, allowNull: false },
      product_id: { type: Sequelize.UUID, allowNull: false },
      business_id: { type: Sequelize.UUID, allowNull: true },
      seller_id: { type: Sequelize.UUID, allowNull: true },
      product_name: { type: Sequelize.STRING, allowNull: false },
      quantity: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1 },
      variant_size: { type: Sequelize.STRING, allowNull: true },
      variant_colour: { type: Sequelize.STRING, allowNull: true },
      unit_price: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      total_price: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      fulfilment: { type: Sequelize.STRING, allowNull: false, defaultValue: "delivery" },
      delivery_location: { type: Sequelize.STRING, allowNull: true },
      phone: { type: Sequelize.STRING, allowNull: false },
      payment_method: { type: Sequelize.STRING, allowNull: false },
      payment_sender_number: { type: Sequelize.STRING, allowNull: true },
      payment_trx_id: { type: Sequelize.STRING, allowNull: true },
      status: { type: Sequelize.STRING, allowNull: false, defaultValue: "pending_payment" },
      decided_by: { type: Sequelize.UUID, allowNull: true },
      decided_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
      deleted_at: { type: Sequelize.DATE, allowNull: true },
    });
  },
  async down(qi) {
    await qi.dropTable("orders");
    await qi.removeColumn("product_variants", "image_url");
    await qi.removeColumn("businesses", "bkash_number");
    await qi.removeColumn("businesses", "nagad_number");
  },
};

/** Append-only product price history (2026-12-16). */
module.exports = {
  async up(qi, Sequelize) {
    await qi.createTable("product_price_history", {
      id: { type: Sequelize.UUID, primaryKey: true },
      product_id: { type: Sequelize.UUID, allowNull: false },
      old_retail_price: { type: Sequelize.DECIMAL(14, 2), allowNull: true },
      new_retail_price: { type: Sequelize.DECIMAL(14, 2), allowNull: false },
      old_wholesale_price: { type: Sequelize.DECIMAL(14, 2), allowNull: true },
      new_wholesale_price: { type: Sequelize.DECIMAL(14, 2), allowNull: false, defaultValue: 0 },
      changed_by: { type: Sequelize.UUID, allowNull: true },
      changed_by_role: { type: Sequelize.STRING, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
    });
  },
  async down(qi) { await qi.dropTable("product_price_history"); },
};

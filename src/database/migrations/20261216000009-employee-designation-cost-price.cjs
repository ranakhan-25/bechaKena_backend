"use strict";
/** Employee designation + product cost price (owner-only). */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("users", "designation", { type: Sequelize.STRING });
    await queryInterface.addColumn("products", "cost_price", { type: Sequelize.DECIMAL(14, 2) });
    await queryInterface.addColumn("users", "salary", { type: Sequelize.DECIMAL(14, 2) });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn("products", "cost_price");
    await queryInterface.removeColumn("users", "salary");
    await queryInterface.removeColumn("users", "designation");
  },
};

"use strict";

/** Business coordinates for nearest search (2026-12-16). */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("businesses", "latitude", {
      type: Sequelize.DECIMAL(10, 7), allowNull: true,
    });
    await queryInterface.addColumn("businesses", "longitude", {
      type: Sequelize.DECIMAL(10, 7), allowNull: true,
    });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn("businesses", "longitude");
    await queryInterface.removeColumn("businesses", "latitude");
  },
};

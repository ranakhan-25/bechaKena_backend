"use strict";

/**
 * Business contact email (user rule, 2026-12-16): shown with the
 * business phone on product/business details so buyers can contact
 * the seller directly. Old businesses fall back to owner email.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("businesses", "contact_email", {
      type: Sequelize.STRING, allowNull: true,
    });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn("businesses", "contact_email");
  },
};

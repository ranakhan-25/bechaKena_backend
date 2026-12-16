"use strict";

/**
 * Product/market optional video (user rule, 2026-12-16): video
 * shows in the details-page gallery beside the photos. Business
 * already had video_url; products and markets get the same
 * nullable column (upload or URL, never fake).
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("products", "video_url", {
      type: Sequelize.STRING, allowNull: true,
    });
    await queryInterface.addColumn("markets", "video_url", {
      type: Sequelize.STRING, allowNull: true,
    });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn("markets", "video_url");
    await queryInterface.removeColumn("products", "video_url");
  },
};

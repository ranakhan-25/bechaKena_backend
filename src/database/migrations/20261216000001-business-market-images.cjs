/** Multiple images for businesses + markets (user rule, 2026-12-16):
 *  images JSONB (1–10, first = cover); image_url stays as cover for
 *  backward compatibility and old rows are backfilled from it. */
module.exports = {
  async up(qi, Sequelize) {
    for (const table of ["businesses", "markets"]) {
      await qi.addColumn(table, "images", {
        type: Sequelize.JSONB, allowNull: false, defaultValue: [],
      });
      await qi.sequelize.query(
        `UPDATE "${table}" SET images = jsonb_build_array(image_url) WHERE image_url IS NOT NULL`,
      );
    }
  },
  async down(qi) {
    for (const table of ["businesses", "markets"]) await qi.removeColumn(table, "images");
  },
};

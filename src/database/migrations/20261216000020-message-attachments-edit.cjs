/**
 * Chat attachments + edit marker (user rule, 2026-12-16):
 * image / video / voice messages share one attachment system;
 * edited_at marks an edited own message. Idempotent so it is
 * safe on the user's existing database and on a fresh one.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const columns = await queryInterface.describeTable("messages").catch(() => ({}));
    const add = async (name, spec) => {
      if (!columns[name]) await queryInterface.addColumn("messages", name, spec);
    };
    await add("attachment_url", { type: Sequelize.STRING, allowNull: true });
    await add("attachment_type", { type: Sequelize.STRING, allowNull: true }); // image|video|audio
    await add("attachment_name", { type: Sequelize.STRING, allowNull: true });
    await add("attachment_size", { type: Sequelize.INTEGER, allowNull: true });
    await add("duration_seconds", { type: Sequelize.INTEGER, allowNull: true });
    await add("edited_at", { type: Sequelize.DATE, allowNull: true });
  },
  async down(queryInterface) {
    for (const name of [
      "attachment_url", "attachment_type", "attachment_name",
      "attachment_size", "duration_seconds", "edited_at",
    ]) {
      await queryInterface.removeColumn("messages", name).catch(() => undefined);
    }
  },
};

/**
 * Complaint related user + admin messaging (user, 2026-12-14):
 * contact_messages gain complainant/related user, relation
 * (against/for) and status; admin_message_logs records every
 * in-site/email/SMS attempt with its honest result.
 */
module.exports = {
  async up(q, S) {
    await q.addColumn("contact_messages", "complainant_user_id", { type: S.UUID, allowNull: true });
    await q.addColumn("contact_messages", "related_user_id", { type: S.UUID, allowNull: true });
    await q.addColumn("contact_messages", "relation", { type: S.STRING, allowNull: true });
    await q.addColumn("contact_messages", "status", {
      type: S.STRING, allowNull: false, defaultValue: "new",
    });
    await q.createTable("admin_message_logs", {
      id: { type: S.UUID, defaultValue: S.UUIDV4, primaryKey: true },
      complaint_id: { type: S.UUID, allowNull: true },
      recipient_user_id: { type: S.UUID, allowNull: false },
      sender_admin_id: { type: S.UUID, allowNull: false },
      channel: { type: S.STRING, allowNull: false },
      subject: { type: S.STRING, allowNull: true },
      body: { type: S.TEXT, allowNull: false },
      status: { type: S.STRING, allowNull: false },
      error: { type: S.TEXT, allowNull: true },
      created_at: { type: S.DATE, allowNull: false, defaultValue: S.fn("NOW") },
      updated_at: { type: S.DATE, allowNull: false, defaultValue: S.fn("NOW") },
      deleted_at: { type: S.DATE, allowNull: true },
    });
  },
  async down(q) {
    await q.dropTable("admin_message_logs");
    await q.removeColumn("contact_messages", "status");
    await q.removeColumn("contact_messages", "relation");
    await q.removeColumn("contact_messages", "related_user_id");
    await q.removeColumn("contact_messages", "complainant_user_id");
  },
};

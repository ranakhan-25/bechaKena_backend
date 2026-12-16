/** Auth tables: users, businesses, employee_join_requests, otp_codes, refresh_tokens, notifications. */
module.exports = {
  async up(q, S) {
    const id = { type: S.UUID, defaultValue: S.UUIDV4, primaryKey: true };
    const ts = {
      created_at: { type: S.DATE, allowNull: false, defaultValue: S.fn("NOW") },
      updated_at: { type: S.DATE, allowNull: false, defaultValue: S.fn("NOW") },
      deleted_at: { type: S.DATE, allowNull: true },
    };
    await q.createTable("users", {
      id, name: { type: S.STRING, allowNull: false },
      email: { type: S.STRING, allowNull: false },
      phone: { type: S.STRING, allowNull: false },
      password_hash: { type: S.STRING, allowNull: true },
      role: { type: S.ENUM("CUSTOMER", "SHOPKEEPER", "EMPLOYEE", "ADMIN"), allowNull: false },
      image_url: { type: S.STRING, allowNull: true },
      google_id: { type: S.STRING, allowNull: true },
      status: { type: S.ENUM("active", "pending_approval", "rejected"), allowNull: false, defaultValue: "active" },
      seller_id: { type: S.UUID, allowNull: true },
      business_id: { type: S.UUID, allowNull: true },
      staff_permissions: { type: S.JSONB, allowNull: true },
      ...ts,
    });
    await q.addIndex("users", ["email", "role"], { unique: true, name: "users_email_role_unique" });
    await q.addIndex("users", ["phone", "role"], { unique: true, name: "users_phone_role_unique" });
    await q.addIndex("users", ["google_id", "role"], { unique: true, name: "users_google_role_unique" });
    await q.createTable("businesses", {
      id, owner_id: { type: S.UUID, allowNull: false, unique: true, references: { model: "users", key: "id" } },
      name: { type: S.STRING, allowNull: false }, category: { type: S.STRING, allowNull: false },
      owner_name: { type: S.STRING, allowNull: false }, phone: { type: S.STRING, allowNull: false },
      location: { type: S.STRING, allowNull: false },
      image_url: { type: S.STRING, allowNull: true }, video_url: { type: S.STRING, allowNull: true },
      video_name: { type: S.STRING, allowNull: true }, ...ts,
    });
    await q.createTable("employee_join_requests", {
      id, employee_id: { type: S.UUID, allowNull: false, references: { model: "users", key: "id" } },
      seller_id: { type: S.UUID, allowNull: true },
      business_email: { type: S.STRING, allowNull: true }, business_phone: { type: S.STRING, allowNull: true },
      otp_verified_at: { type: S.DATE, allowNull: true },
      status: { type: S.ENUM("pending", "approved", "rejected"), allowNull: false, defaultValue: "pending" },
      requested_at: { type: S.DATE, allowNull: true }, decided_at: { type: S.DATE, allowNull: true },
      decided_by: { type: S.UUID, allowNull: true }, ...ts,
    });
    await q.createTable("otp_codes", {
      id, target: { type: S.STRING, allowNull: false }, channel: { type: S.STRING, allowNull: false },
      purpose: { type: S.ENUM("LOGIN", "REGISTER", "PASSWORD_RESET"), allowNull: false },
      role: { type: S.STRING, allowNull: true }, code_hash: { type: S.STRING, allowNull: false },
      user_id: { type: S.UUID, allowNull: true }, join_request_id: { type: S.UUID, allowNull: true },
      expires_at: { type: S.DATE, allowNull: false },
      attempts: { type: S.INTEGER, allowNull: false, defaultValue: 0 },
      consumed_at: { type: S.DATE, allowNull: true },
      created_at: ts.created_at, updated_at: ts.updated_at,
    });
    await q.createTable("refresh_tokens", {
      id, user_id: { type: S.UUID, allowNull: false, references: { model: "users", key: "id" } },
      token_hash: { type: S.STRING, allowNull: false, unique: true },
      expires_at: { type: S.DATE, allowNull: false }, revoked_at: { type: S.DATE, allowNull: true },
      replaced_by_id: { type: S.UUID, allowNull: true },
      user_agent: { type: S.STRING, allowNull: true }, ip: { type: S.STRING, allowNull: true },
      created_at: ts.created_at, updated_at: ts.updated_at,
    });
    await q.createTable("notifications", {
      id, user_id: { type: S.UUID, allowNull: false, references: { model: "users", key: "id" } },
      type: { type: S.STRING, allowNull: false }, title: { type: S.STRING, allowNull: false },
      body: { type: S.TEXT, allowNull: true }, href: { type: S.STRING, allowNull: true },
      is_read: { type: S.BOOLEAN, allowNull: false, defaultValue: false },
      metadata: { type: S.JSONB, allowNull: true }, ...ts,
    });
  },
  async down(q) {
    for (const t of ["notifications", "refresh_tokens", "otp_codes", "employee_join_requests", "businesses", "users"])
      await q.dropTable(t);
  },
};

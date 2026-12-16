"use strict";
/**
 * Fix (user report, 2026-12-16): GET /api/v1/products/:id failed
 * with `column Wishlist.deleted_at does not exist` (pg 42703).
 * The global Sequelize define is paranoid:true, so every model
 * that does not opt out filters on deleted_at — but these tables
 * were created without the column:
 *   wishlists, baki_entries, creditor_entries, messages,
 *   conversations, business_follows, product_analytics_events
 * (same class of bug as site_settings/audit_logs on 2026-12-14).
 * Idempotent: adds deleted_at only where the table exists and
 * the column is missing, so it is safe on the user's existing
 * DB and on a fresh DB.
 */
const TABLES = [
  "wishlists",
  "baki_entries",
  "creditor_entries",
  "messages",
  "conversations",
  "business_follows",
  "product_analytics_events",
];

module.exports = {
  async up(q) {
    for (const table of TABLES) {
      const [rows] = await q.sequelize.query(
        `SELECT 1 FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = '${table}'`,
      );
      if (rows.length > 0) {
        await q.sequelize.query(
          `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;`,
        );
      }
    }
  },
  async down(q) {
    for (const table of TABLES) {
      await q.sequelize.query(
        `ALTER TABLE IF EXISTS "${table}" DROP COLUMN IF EXISTS deleted_at;`,
      );
    }
  },
};

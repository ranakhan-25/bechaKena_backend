import { Column, DataType, Model, Table } from "sequelize-typescript";

/**
 * Admin message sent about a complaint (user rule, 2026-12-14):
 * one row per channel attempt (in-site / email / SMS) with the
 * honest result — sent, not_configured (env missing, never faked)
 * or failed. Admin-only audit trail of who sent what to whom.
 */
@Table({ tableName: "admin_message_logs", paranoid: true, underscored: true })
export class AdminMessageLog extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: true }) declare complaintId: string | null;
  @Column({ type: DataType.UUID, allowNull: false }) declare recipientUserId: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare senderAdminId: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare channel: string;
  @Column({ type: DataType.STRING, allowNull: true }) declare subject: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare body: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare status: string;
  @Column({ type: DataType.TEXT, allowNull: true }) declare error: string | null;
}

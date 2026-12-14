import { Column, DataType, Model, Table } from "sequelize-typescript";
/** Append-only audit trail for admin/owner decisions (user rule). */
// paranoid:false — append-only log, no deleted_at column; the
// global paranoid:true default broke every audit query the same
// way as site_settings (2026-12-14).
@Table({ tableName: "audit_logs", underscored: true, updatedAt: false, paranoid: false })
export class AuditLog extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: true }) declare actorId: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare actorRole: string | null;
  @Column({ type: DataType.STRING, allowNull: false }) declare action: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare targetType: string;
  @Column({ type: DataType.STRING, allowNull: true }) declare targetId: string | null;
  @Column({ type: DataType.JSONB, allowNull: true }) declare before: Record<string, unknown> | null;
  @Column({ type: DataType.JSONB, allowNull: true }) declare after: Record<string, unknown> | null;
  @Column({ type: DataType.JSONB, allowNull: true }) declare metadata: Record<string, unknown> | null;
}

import { Column, DataType, Model, Table } from "sequelize-typescript";
/** Append-only audit trail for admin/owner decisions (user rule). */
@Table({ tableName: "audit_logs", underscored: true, updatedAt: false })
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

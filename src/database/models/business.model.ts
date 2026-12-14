import { Column, DataType, Model, Table } from "sequelize-typescript";
export type BusinessStatus = "pending" | "approved" | "suspended";
/**
 * A business (ব্যবসা). One ব্যবসায়ী account may hold several
 * businesses; users.business_id points at the primary one.
 * Only status="approved" businesses are public (user rule,
 * 2026-12-14); admin can set pending/suspended, soft-delete and
 * restore. market_id = the market it is arranged under, if any.
 */
@Table({ tableName: "businesses", paranoid: true, underscored: true })
export class Business extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: true }) declare ownerId: string | null;
  @Column({ type: DataType.STRING, allowNull: false }) declare name: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare category: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare ownerName: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare phone: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare location: string;
  @Column({ type: DataType.STRING, allowNull: true }) declare imageUrl: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare videoUrl: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare videoName: string | null;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "approved" }) declare status: BusinessStatus;
  @Column({ type: DataType.UUID, allowNull: true }) declare marketId: string | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare creatorId: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare creatorRole: string | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare decidedBy: string | null;
  @Column({ type: DataType.DATE, allowNull: true }) declare decidedAt: Date | null;
}

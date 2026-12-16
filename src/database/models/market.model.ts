import { Column, DataType, Model, Table } from "sequelize-typescript";
export type MarketStatus = "pending" | "approved" | "rejected" | "suspended";
/**
 * One row per market. A ব্যবসায়ী creation REQUEST is a row with
 * source="request", status="pending" until admin approves
 * (status="approved" = live on public /markets) or rejects
 * (status="rejected", kept visible to admin, never public).
 * Admin-created markets start approved (user rule, 2026-12-14).
 */
@Table({ tableName: "markets", paranoid: true, underscored: true })
export class Market extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare name: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare location: string;
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: "" }) declare description: string;
  @Column({ type: DataType.STRING, allowNull: true }) declare contactPhone: string | null;
  /** Cover image (= images[0]); kept for backward compatibility. */
  @Column({ type: DataType.STRING, allowNull: true }) declare imageUrl: string | null;
  /** All market images (1–10), first = cover (user rule, 2026-12-16). */
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] }) declare images: string[];
  /** Optional market video (upload or URL), shown in details gallery (2026-12-16). */
  @Column({ type: DataType.STRING, allowNull: true }) declare videoUrl: string | null;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "pending" }) declare status: MarketStatus;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "request" }) declare source: "request" | "admin";
  @Column({ type: DataType.UUID, allowNull: true }) declare creatorId: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare creatorRole: string | null;
  /** Requester's business UUID, when the requester has one. */
  @Column({ type: DataType.UUID, allowNull: true }) declare businessId: string | null;
  @Column({ type: DataType.DATE, allowNull: true }) declare requestedAt: Date | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare decidedBy: string | null;
  @Column({ type: DataType.DATE, allowNull: true }) declare decidedAt: Date | null;
}

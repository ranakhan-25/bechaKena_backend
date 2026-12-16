import { Column, DataType, Model, Table } from "sequelize-typescript";
export type BusinessStatus = "pending" | "approved" | "suspended" | "rejected";
/**
 * A business (ব্যবসা). One ব্যবসায়ী account may hold several
 * businesses; users.business_id points at the primary one.
 * Approval first (user rule, 2026-12-14): a ব্যবসায়ী-created
 * business is "pending" until admin approves ("rejected" keeps
 * the data soft for fix + resubmit); only "approved" is public.
 * Admin-created businesses are approved immediately.
 */
@Table({ tableName: "businesses", paranoid: true, underscored: true })
export class Business extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: true }) declare ownerId: string | null;
  @Column({ type: DataType.STRING, allowNull: false }) declare name: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare category: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare ownerName: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare phone: string;
  /** Contact email shown to buyers on product/business details (2026-12-16). */
  @Column({ type: DataType.STRING, allowNull: true }) declare contactEmail: string | null;
  @Column({ type: DataType.DECIMAL(10, 7), allowNull: true }) declare latitude: string | null;
  @Column({ type: DataType.DECIMAL(10, 7), allowNull: true }) declare longitude: string | null;
  @Column({ type: DataType.STRING, allowNull: false }) declare location: string;
  /** Cover image (= images[0]); kept for backward compatibility. */
  @Column({ type: DataType.STRING, allowNull: true }) declare imageUrl: string | null;
  /** All business images (1–10), first = cover (user rule, 2026-12-16). */
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] }) declare images: string[];
  /** Manual payment numbers shown at checkout (bKash/Nagad only). */
  @Column({ type: DataType.STRING, allowNull: true }) declare bkashNumber: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare nagadNumber: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare videoUrl: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare videoName: string | null;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "approved" }) declare status: BusinessStatus;
  @Column({ type: DataType.UUID, allowNull: true }) declare marketId: string | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare creatorId: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare creatorRole: string | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare decidedBy: string | null;
  @Column({ type: DataType.DATE, allowNull: true }) declare decidedAt: Date | null;
}

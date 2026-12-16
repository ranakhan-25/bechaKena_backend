import { Column, DataType, Model, Table } from "sequelize-typescript";
export type ProductStatus = "active" | "pending" | "suspended";
@Table({ tableName: "products", paranoid: true, underscored: true })
export class Product extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: true }) declare businessId: string | null;
  /** Seller (ব্যবসায়ী) user UUID the product is scoped to. */
  @Column({ type: DataType.UUID, allowNull: true }) declare ownerId: string | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare creatorId: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare creatorRole: string | null;
  @Column({ type: DataType.STRING, allowNull: false }) declare name: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare category: string;
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: "" }) declare description: string;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: false }) declare retailPrice: string;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: false, defaultValue: 0 }) declare wholesalePrice: string;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare stockQuantity: number;
  /** Stored image URLs (1–10), in upload order; first = cover. */
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] }) declare images: string[];
  /** Optional product video (upload or URL), shown in details gallery (2026-12-16). */
  @Column({ type: DataType.STRING, allowNull: true }) declare videoUrl: string | null;
  /** Real analytics counts (user rule, 2026-12-16). */
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) declare viewCount: number;
  /** ক্রয়মূল্য — owner/admin only, never public (2026-12-16). */
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: true }) declare costPrice: string | null;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) declare shareCount: number;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: true }) declare offerPrice: string | null;
  @Column({ type: DataType.DATE, allowNull: true }) declare offerStartsAt: Date | null;
  @Column({ type: DataType.DATE, allowNull: true }) declare offerEndsAt: Date | null;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "active" }) declare status: ProductStatus;
  @Column({ type: DataType.UUID, allowNull: true }) declare decidedBy: string | null;
  @Column({ type: DataType.DATE, allowNull: true }) declare decidedAt: Date | null;
}

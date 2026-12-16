import { Column, CreatedAt, DataType, Model, PrimaryKey, Table } from "sequelize-typescript";

/**
 * Product view/share events (user rule, 2026-12-16): WHO viewed or
 * shared, so the ব্যবসায়ী analytics page can list them. Logged-in
 * user_id is saved; a guest event has user_id NULL and is shown as
 * "অতিথি" — never an invented name. Wishlist people come from the
 * wishlists table itself, so removing a wishlist removes the row.
 */
@Table({ tableName: "product_analytics_events", underscored: true, timestamps: true, updatedAt: false })
export class ProductAnalyticsEvent extends Model {
  @PrimaryKey @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4 })
  declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare productId: string;
  @Column({ type: DataType.UUID, allowNull: true }) declare userId: string | null;
  @Column({ type: DataType.STRING, allowNull: false }) declare type: "view" | "share";
  @CreatedAt @Column({ type: DataType.DATE }) declare createdAt: Date;
}

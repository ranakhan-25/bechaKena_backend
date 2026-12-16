import { Column, CreatedAt, DataType, Model, PrimaryKey, Table } from "sequelize-typescript";

/** ক্রেতার wishlist — one row per user+product (user rule, 2026-12-16). */
@Table({ tableName: "wishlists", underscored: true, timestamps: true, updatedAt: false })
export class Wishlist extends Model {
  @PrimaryKey @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4 })
  declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) userId!: string;
  @Column({ type: DataType.UUID, allowNull: false }) productId!: string;
  @CreatedAt @Column({ type: DataType.DATE }) declare createdAt: Date;
}

import { Column, DataType, Model, Table } from "sequelize-typescript";
/** Append-only price history (user rule, 2026-12-16): every retail/
 *  wholesale change keeps old + new price, who changed it and when.
 *  Previous price is shown ONLY from this real history. */
@Table({ tableName: "product_price_history", paranoid: false, underscored: true, updatedAt: false })
export class ProductPriceHistory extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare productId: string;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: true }) declare oldRetailPrice: string | null;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: false }) declare newRetailPrice: string;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: true }) declare oldWholesalePrice: string | null;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: false, defaultValue: 0 }) declare newWholesalePrice: string;
  @Column({ type: DataType.UUID, allowNull: true }) declare changedBy: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare changedByRole: string | null;
}

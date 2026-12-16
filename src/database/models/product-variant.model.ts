import { Column, DataType, Model, Table } from "sequelize-typescript";
@Table({ tableName: "product_variants", paranoid: true, underscored: true })
export class ProductVariant extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare productId: string;
  @Column({ type: DataType.STRING, allowNull: true }) declare size: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare colour: string | null;
  @Column({ type: DataType.INTEGER, allowNull: true }) declare stockQuantity: number | null;
  /** This colour/variant's own photo (one of the product images). */
  @Column({ type: DataType.STRING, allowNull: true }) declare imageUrl: string | null;
}

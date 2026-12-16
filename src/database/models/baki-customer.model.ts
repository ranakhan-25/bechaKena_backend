import { Column, DataType, Model, Table } from "sequelize-typescript";
/** বাকির খাতার ক্রেতা (user rule, 2026-12-16). */
@Table({ tableName: "baki_customers", paranoid: true, underscored: true })
export class BakiCustomer extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare sellerId: string;
  @Column({ type: DataType.UUID, allowNull: true }) declare customerUserId: string | null;
  @Column({ type: DataType.STRING, allowNull: false }) declare name: string;
  @Column({ type: DataType.STRING, allowNull: true }) declare phone: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare location: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare imageUrl: string | null;
}

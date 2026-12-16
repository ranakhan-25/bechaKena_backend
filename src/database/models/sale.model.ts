import { Column, DataType, Model, Table } from "sequelize-typescript";
export type SalePayment = "cash" | "bkash" | "nagad" | "baki";
/** Counter sale entry (user rule, 2026-12-16), append-only. */
@Table({ tableName: "sales", paranoid: true, underscored: true })
export class Sale extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare sellerId: string;
  @Column({ type: DataType.UUID, allowNull: true }) declare businessId: string | null;
  @Column({ type: DataType.UUID, allowNull: false }) declare productId: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare productName: string;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 1 }) declare quantity: number;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: false }) declare unitPrice: string;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: false }) declare totalPrice: string;
  @Column({ type: DataType.STRING, allowNull: true }) declare buyerName: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare buyerPhone: string | null;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "cash" }) declare paymentMethod: SalePayment;
  @Column({ type: DataType.UUID, allowNull: true }) declare createdBy: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare createdByName: string | null;
}

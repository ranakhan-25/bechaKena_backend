import { Column, DataType, Model, Table } from "sequelize-typescript";
/** খরচ entry (user rule, 2026-12-16), soft delete + audit. */
@Table({ tableName: "expenses", paranoid: true, underscored: true })
export class Expense extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare sellerId: string;
  @Column({ type: DataType.UUID, allowNull: true }) declare businessId: string | null;
  @Column({ type: DataType.STRING, allowNull: false }) declare category: string;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: false }) declare amount: string;
  @Column({ type: DataType.DATEONLY, allowNull: false }) declare expenseDate: string;
  @Column({ type: DataType.TEXT, allowNull: true }) declare description: string | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare productId: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare productName: string | null;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "cash" }) declare paymentMethod: string;
  @Column({ type: DataType.STRING, allowNull: true }) declare receiptUrl: string | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare createdBy: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare createdByName: string | null;
}

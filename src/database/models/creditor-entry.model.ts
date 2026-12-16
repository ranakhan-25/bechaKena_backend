import { Column, CreatedAt, DataType, Model, Table } from "sequelize-typescript";
/** Append-only পাওনাদার ledger entry. */
@Table({ tableName: "creditor_entries", underscored: true, timestamps: true, updatedAt: false })
export class CreditorEntry extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare creditorId: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare sellerId: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare type: "due" | "payment" | "correction";
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: false }) declare amount: string;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: false }) declare balanceAfter: string;
  @Column({ type: DataType.TEXT, allowNull: true }) declare description: string | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare createdBy: string | null;
  @CreatedAt @Column({ type: DataType.DATE }) declare createdAt: Date;
}

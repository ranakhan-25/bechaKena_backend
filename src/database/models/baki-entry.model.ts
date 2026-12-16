import { Column, CreatedAt, DataType, Model, Table } from "sequelize-typescript";
export type BakiEntryType = "due" | "payment" | "correction";
/** Append-only বাকি ledger entry — never edited/deleted. */
@Table({ tableName: "baki_entries", underscored: true, timestamps: true, updatedAt: false })
export class BakiEntry extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare bakiCustomerId: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare sellerId: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare type: BakiEntryType;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: false }) declare amount: string;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: false }) declare balanceAfter: string;
  @Column({ type: DataType.TEXT, allowNull: true }) declare description: string | null;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) declare flagged: boolean;
  @Column({ type: DataType.UUID, allowNull: true }) declare createdBy: string | null;
  @CreatedAt @Column({ type: DataType.DATE }) declare createdAt: Date;
}

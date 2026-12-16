import { Column, DataType, Model, Table } from "sequelize-typescript";
/** পাওনাদার (user rule, 2026-12-16) — employee cannot see. */
@Table({ tableName: "creditors", paranoid: true, underscored: true })
export class Creditor extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare sellerId: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare name: string;
  @Column({ type: DataType.STRING, allowNull: true }) declare phone: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare location: string | null;
  /** কোন কাজের জন্য পায় — পণ্য কেনা/ভাড়া/ধার ইত্যাদি। */
  @Column({ type: DataType.STRING, allowNull: false }) declare reason: string;
  @Column({ type: DataType.TEXT, allowNull: true }) declare description: string | null;
  @Column({ type: DataType.DATEONLY, allowNull: true }) declare dueDate: string | null;
  @Column({ type: DataType.DATEONLY, allowNull: true }) declare settlementDate: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare attachmentUrl: string | null;
}

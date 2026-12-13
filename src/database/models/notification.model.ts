import { Column, DataType, Model, Table } from "sequelize-typescript";
@Table({ tableName: "notifications", paranoid: true, underscored: true })
export class Notification extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare userId: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare type: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare title: string;
  @Column({ type: DataType.TEXT, allowNull: true }) declare body: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare href: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false }) declare isRead: boolean;
  @Column({ type: DataType.JSONB, allowNull: true }) declare metadata: Record<string, unknown> | null;
}

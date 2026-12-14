import { Column, DataType, Model, Table } from "sequelize-typescript";
@Table({ tableName: "categories", paranoid: true, underscored: true })
export class Category extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.STRING, allowNull: false, unique: true }) declare key: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare nameBn: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare nameEn: string;
  @Column({ type: DataType.TEXT, allowNull: true }) declare description: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare parentKey: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare icon: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare imageUrl: string | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare order: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true }) declare isActive: boolean;
}

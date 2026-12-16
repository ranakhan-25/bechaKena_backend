import { Column, DataType, Model, Table } from "sequelize-typescript";
@Table({ tableName: "permissions", paranoid: true, underscored: true })
export class PermissionRecord extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.STRING, allowNull: false, unique: true }) declare key: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare nameBn: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare nameEn: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare module: string;
  @Column({ type: DataType.TEXT, allowNull: true }) declare description: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false }) declare isBuiltIn: boolean;
}

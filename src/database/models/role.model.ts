import { Column, DataType, Model, Table } from "sequelize-typescript";
/** Built-in + admin-created dynamic roles (user rule, 2026-12-13/14). */
@Table({ tableName: "roles", paranoid: true, underscored: true })
export class RoleRecord extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.STRING, allowNull: false, unique: true }) declare key: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare nameBn: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare nameEn: string;
  @Column({ type: DataType.TEXT, allowNull: true }) declare description: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false }) declare isBuiltIn: boolean;
  /** Default permission keys ticked for this role. */
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] }) declare permissions: string[];
  /** Default sidebar menu keys ticked for this role. */
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] }) declare menus: string[];
}

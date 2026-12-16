import { Column, DataType, Model, Table } from "sequelize-typescript";
@Table({ tableName: "sidebar_menus", paranoid: true, underscored: true })
export class SidebarMenuRecord extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.STRING, allowNull: false, unique: true }) declare key: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare labelBn: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare labelEn: string;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "dashboard" }) declare icon: string;
  /** Null/empty route = parent group header (nested menu, 2026-12-14). */
  @Column({ type: DataType.STRING, allowNull: true }) declare route: string | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare order: number;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true }) declare isActive: boolean;
  /** Parent menu key for nesting; null = root level. */
  @Column({ type: DataType.STRING, allowNull: true }) declare parentKey: string | null;
  /** Which dashboard the menu belongs to (all/admin/business/customer/employee). */
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "all" }) declare targetModule: string;
  /** Role key that may see it, or "all". */
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "all" }) declare visibility: string;
}

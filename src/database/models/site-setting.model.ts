import { Column, DataType, Model, Table } from "sequelize-typescript";

/**
 * Admin-managed site settings (user rule, 2026-12-14): one JSONB
 * value per key (landingHero, landingSlider, landingCategoryArch,
 * future Settings-dropdown items). Admin edits from Admin →
 * সেটিংস dropdown; public landing reads the saved value and falls
 * back to the built-in config when no row/value exists yet, so the
 * site is never blank. Reset clears the value (audit-logged).
 */
// paranoid:false — global define is paranoid:true but this table
// has no deleted_at (reset clears the value instead); without
// this every query failed with column "deleted_at" does not
// exist (user report, 2026-12-14).
@Table({ tableName: "site_settings", underscored: true, paranoid: false })
export class SiteSetting extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.STRING, allowNull: false, unique: true }) declare key: string;
  @Column({ type: DataType.JSONB, allowNull: true }) declare value: Record<string, unknown> | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare updatedBy: string | null;
}

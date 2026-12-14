import { Column, DataType, Model, Table } from "sequelize-typescript";

/**
 * Subscription plans (user rule, 2026-12-14): admin-managed,
 * bn/en name/description/features, price + duration, and admin
 * ticks where each plan shows (packages page and/or landing).
 * No dummy plans are seeded — public lists stay honestly empty
 * until the admin creates real plans.
 */
@Table({ tableName: "subscription_plans", paranoid: true, underscored: true })
export class SubscriptionPlan extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare nameBn: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare nameEn: string;
  @Column({ type: DataType.TEXT, allowNull: true }) declare descriptionBn: string | null;
  @Column({ type: DataType.TEXT, allowNull: true }) declare descriptionEn: string | null;
  @Column({ type: DataType.DECIMAL(12, 2), allowNull: false, defaultValue: 0 }) declare priceBdt: string;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 1 }) declare durationValue: number;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "months" }) declare durationUnit: string;
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] }) declare featuresBn: string[];
  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: [] }) declare featuresEn: string[];
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true }) declare isActive: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false }) declare isHighlighted: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: true }) declare showOnPackagesPage: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false }) declare showOnLanding: boolean;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare order: number;
  @Column({ type: DataType.UUID, allowNull: true }) declare creatorId: string | null;
}

import { Column, DataType, Model, Table } from "sequelize-typescript";
import { Role } from "../../common/constants/roles";

/**
 * Account status (user rule, 2026-12-14): pending / active /
 * rejected / banned (+ soft-deleted via deleted_at). Employees
 * awaiting owner approval keep the historic "pending_approval"
 * value; both mean pending. Rejected/banned cannot log in.
 */
export enum UserStatus {
  ACTIVE = "active",
  PENDING = "pending",
  PENDING_APPROVAL = "pending_approval",
  REJECTED = "rejected",
  BANNED = "banned",
}

@Table({ tableName: "users", paranoid: true, underscored: true,
  indexes: [
    { name: "users_email_role_unique", unique: true, fields: ["email", "role"] },
    { name: "users_phone_role_unique", unique: true, fields: ["phone", "role"] },
    { name: "users_google_role_unique", unique: true, fields: ["google_id", "role"] },
  ] })
export class User extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare name: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare email: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare phone: string;
  @Column({ type: DataType.STRING, allowNull: true }) declare passwordHash: string | null;
  /**
   * Built-in role key (CUSTOMER/SHOPKEEPER/EMPLOYEE/ADMIN) or an
   * admin-created dynamic role key. Uniqueness is per role:
   * email+role and phone+role (same email/phone may hold several
   * role accounts — user rule, 2026-12-13).
   */
  @Column({ type: DataType.STRING, allowNull: false }) declare role: Role | string;
  @Column({ type: DataType.STRING, allowNull: true }) declare imageUrl: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare googleId: string | null;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: UserStatus.ACTIVE }) declare status: UserStatus;
  /** Employee: seller (business owner) user UUID. Shopkeeper: own id. */
  @Column({ type: DataType.UUID, allowNull: true }) declare sellerId: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare designation: string | null;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: true }) declare salary: string | null;
  /** Employee joining date (owner-entered); null = account creation date. */
  @Column({ type: DataType.DATEONLY, allowNull: true }) declare joinedAt: string | null;
  /** Personal UI preferences (own font/size/accent only). */
  @Column({ type: DataType.STRING, allowNull: true }) declare uiFont: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare uiFontSize: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare uiAccent: string | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare businessId: string | null;
  @Column({ type: DataType.JSONB, allowNull: true }) declare staffPermissions: string[] | null;
  /**
   * Per-user permission tick override set by admin (user rule,
   * 2026-12-14). null = inherit the role defaults; an array
   * (even empty) is this user's exact permission set.
   */
  @Column({ type: DataType.JSONB, allowNull: true }) declare permissions: string[] | null;
  /** Per-user sidebar menu tick override; null = role defaults. */
  @Column({ type: DataType.JSONB, allowNull: true }) declare menus: string[] | null;
  /** Admin who created this account from the admin dashboard. */
  @Column({ type: DataType.UUID, allowNull: true }) declare createdBy: string | null;
}

import { Column, DataType, Model, Table } from "sequelize-typescript";
import { Role } from "../../common/constants/roles";

export enum UserStatus { ACTIVE="active", PENDING_APPROVAL="pending_approval", REJECTED="rejected" }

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
  @Column({ type: DataType.ENUM(...Object.values(Role)), allowNull: false }) declare role: Role;
  @Column({ type: DataType.STRING, allowNull: true }) declare imageUrl: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare googleId: string | null;
  @Column({ type: DataType.ENUM(...Object.values(UserStatus)), allowNull: false, defaultValue: UserStatus.ACTIVE }) declare status: UserStatus;
  /** Employee: seller (business owner) user UUID. Shopkeeper: own id. */
  @Column({ type: DataType.UUID, allowNull: true }) declare sellerId: string | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare businessId: string | null;
  @Column({ type: DataType.JSONB, allowNull: true }) declare staffPermissions: string[] | null;
}

import { Column, DataType, Model, Table } from "sequelize-typescript";
@Table({ tableName: "contact_messages", paranoid: true, underscored: true })
export class ContactMessage extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare name: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare email: string;
  @Column({ type: DataType.STRING, allowNull: true }) declare phone: string | null;
  @Column({ type: DataType.STRING, allowNull: false }) declare topic: string;
  @Column({ type: DataType.STRING, allowNull: true }) declare orderNumber: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare message: string;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "bn" }) declare locale: string;
  /** Logged-in complainant account (null = guest submission). */
  @Column({ type: DataType.UUID, allowNull: true }) declare complainantUserId: string | null;
  /** User the complaint is against / in favour of (admin assigns). */
  @Column({ type: DataType.UUID, allowNull: true }) declare relatedUserId: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare relation: string | null;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "new" }) declare status: string;
}

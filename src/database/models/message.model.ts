import { Column, CreatedAt, DataType, Model, PrimaryKey, Table } from "sequelize-typescript";

/** One chat message; readAt = read receipt (দেখা হয়েছে). */
@Table({ tableName: "messages", underscored: true, timestamps: true, updatedAt: false })
export class Message extends Model {
  @PrimaryKey @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4 })
  declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare conversationId: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare senderId: string;
  /** CUSTOMER = buyer side, BUSINESS = owner/employee side. */
  @Column({ type: DataType.STRING, allowNull: false }) declare senderSide: "CUSTOMER" | "BUSINESS";
  @Column({ type: DataType.TEXT, allowNull: false }) declare body: string;
  @Column({ type: DataType.DATE, allowNull: true }) declare readAt: Date | null;
  @CreatedAt @Column({ type: DataType.DATE }) declare createdAt: Date;
}

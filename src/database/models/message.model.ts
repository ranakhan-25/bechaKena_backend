import { Column, CreatedAt, DataType, Model, PrimaryKey, Table } from "sequelize-typescript";

/**
 * One chat message; readAt = read receipt (দেখা হয়েছে).
 * Attachment (image/video/voice) shares one system
 * (user rule, 2026-12-16); body may be empty for a
 * attachment-only message. editedAt = সম্পাদিত চিহ্ন.
 */
@Table({ tableName: "messages", underscored: true, timestamps: true, updatedAt: false })
export class Message extends Model {
  @PrimaryKey @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4 })
  declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare conversationId: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare senderId: string;
  /** CUSTOMER = buyer side, BUSINESS = owner/employee side. */
  @Column({ type: DataType.STRING, allowNull: false }) declare senderSide: "CUSTOMER" | "BUSINESS";
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: "" }) declare body: string;
  @Column({ type: DataType.STRING, allowNull: true }) declare attachmentUrl: string | null;
  @Column({ type: DataType.STRING, allowNull: true })
  declare attachmentType: "image" | "video" | "audio" | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare attachmentName: string | null;
  @Column({ type: DataType.INTEGER, allowNull: true }) declare attachmentSize: number | null;
  @Column({ type: DataType.INTEGER, allowNull: true }) declare durationSeconds: number | null;
  @Column({ type: DataType.DATE, allowNull: true }) declare editedAt: Date | null;
  @Column({ type: DataType.DATE, allowNull: true }) declare readAt: Date | null;
  @CreatedAt @Column({ type: DataType.DATE }) declare createdAt: Date;
}

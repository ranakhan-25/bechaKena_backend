import { Column, CreatedAt, DataType, Model, PrimaryKey, Table, UpdatedAt } from "sequelize-typescript";

/** Buyer↔business chat about one product (user rule, 2026-12-16):
 *  one thread per customer + business + product. */
@Table({ tableName: "conversations", underscored: true, timestamps: true })
export class Conversation extends Model {
  @PrimaryKey @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4 })
  declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare customerId: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare businessId: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare productId: string;
  /** Business owner user UUID (seller side). */
  @Column({ type: DataType.UUID, allowNull: true }) declare sellerId: string | null;
  @Column({ type: DataType.DATE, allowNull: true }) declare lastMessageAt: Date | null;
  @CreatedAt @Column({ type: DataType.DATE }) declare createdAt: Date;
  @UpdatedAt @Column({ type: DataType.DATE }) declare updatedAt: Date;
}

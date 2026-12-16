import { Column, DataType, Model, Table } from "sequelize-typescript";
@Table({ tableName: "refresh_tokens", paranoid: false, underscored: true })
export class RefreshToken extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare userId: string;
  @Column({ type: DataType.STRING, allowNull: false, unique: true }) declare tokenHash: string;
  @Column({ type: DataType.DATE, allowNull: false }) declare expiresAt: Date;
  @Column({ type: DataType.DATE, allowNull: true }) declare revokedAt: Date | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare replacedById: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare userAgent: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare ip: string | null;
}

import { Column, DataType, Model, Table } from "sequelize-typescript";
export enum OtpPurpose { LOGIN="LOGIN", REGISTER="REGISTER", PASSWORD_RESET="PASSWORD_RESET" }
@Table({ tableName: "otp_codes", paranoid: false, underscored: true })
export class OtpCode extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare target: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare channel: string;
  @Column({ type: DataType.ENUM(...Object.values(OtpPurpose)), allowNull: false }) declare purpose: OtpPurpose;
  @Column({ type: DataType.STRING, allowNull: true }) declare role: string | null;
  @Column({ type: DataType.STRING, allowNull: false }) declare codeHash: string;
  @Column({ type: DataType.UUID, allowNull: true }) declare userId: string | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare joinRequestId: string | null;
  @Column({ type: DataType.DATE, allowNull: false }) declare expiresAt: Date;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare attempts: number;
  @Column({ type: DataType.DATE, allowNull: true }) declare consumedAt: Date | null;
}

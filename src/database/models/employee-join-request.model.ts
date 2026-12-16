import { Column, DataType, Model, Table } from "sequelize-typescript";
export enum JoinStatus { PENDING="pending", APPROVED="approved", REJECTED="rejected" }
@Table({ tableName: "employee_join_requests", paranoid: true, underscored: true })
export class EmployeeJoinRequest extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare employeeId: string;
  @Column({ type: DataType.UUID, allowNull: true }) declare sellerId: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare businessEmail: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare businessPhone: string | null;
  @Column({ type: DataType.DATE, allowNull: true }) declare otpVerifiedAt: Date | null;
  @Column({ type: DataType.ENUM(...Object.values(JoinStatus)), allowNull: false, defaultValue: JoinStatus.PENDING }) declare status: JoinStatus;
  @Column({ type: DataType.DATE, allowNull: true }) declare requestedAt: Date | null;
  @Column({ type: DataType.DATE, allowNull: true }) declare decidedAt: Date | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare decidedBy: string | null;
}

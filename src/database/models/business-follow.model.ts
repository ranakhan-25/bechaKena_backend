import { Column, CreatedAt, DataType, Model, PrimaryKey, Table } from "sequelize-typescript";

/** Follow/star a business (user rule, 2026-12-16). */
@Table({ tableName: "business_follows", underscored: true, timestamps: true, updatedAt: false })
export class BusinessFollow extends Model {
  @PrimaryKey @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4 })
  declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare userId: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare businessId: string;
  @CreatedAt @Column({ type: DataType.DATE }) declare createdAt: Date;
}

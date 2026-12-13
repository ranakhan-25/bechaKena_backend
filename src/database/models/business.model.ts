import { Column, DataType, Model, Table } from "sequelize-typescript";
@Table({ tableName: "businesses", paranoid: true, underscored: true })
export class Business extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: false, unique: true }) declare ownerId: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare name: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare category: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare ownerName: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare phone: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare location: string;
  @Column({ type: DataType.STRING, allowNull: true }) declare imageUrl: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare videoUrl: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare videoName: string | null;
}

import { Column, DataType, Model, Table } from "sequelize-typescript";
export type OrderStatus = "pending_payment" | "pending_verification" | "confirmed" | "packed" | "delivered" | "rejected" | "cancelled" | "failed";
export type PaymentMethod = "bkash" | "nagad" | "sslcommerz";
/**
 * Customer order (user rule, 2026-12-16). Price is computed
 * server-side from the product row; payment is manual bKash/Nagad
 * TrxID verification unless gateway env keys are configured —
 * never a fake payment success. Stock is reserved on create and
 * restored on reject/cancel.
 */
@Table({ tableName: "orders", paranoid: true, underscored: true })
export class Order extends Model {
  @Column({ type: DataType.UUID, defaultValue: DataType.UUIDV4, primaryKey: true }) declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare customerId: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare productId: string;
  @Column({ type: DataType.UUID, allowNull: true }) declare businessId: string | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare sellerId: string | null;
  @Column({ type: DataType.STRING, allowNull: false }) declare productName: string;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 1 }) declare quantity: number;
  @Column({ type: DataType.STRING, allowNull: true }) declare variantSize: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare variantColour: string | null;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: false }) declare unitPrice: string;
  @Column({ type: DataType.DECIMAL(14, 2), allowNull: false }) declare totalPrice: string;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "delivery" }) declare fulfilment: "delivery" | "pickup";
  @Column({ type: DataType.STRING, allowNull: true }) declare deliveryLocation: string | null;
  @Column({ type: DataType.STRING, allowNull: false }) declare phone: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare paymentMethod: PaymentMethod;
  /** Number the customer sent money from (manual flow). */
  @Column({ type: DataType.STRING, allowNull: true }) declare paymentSenderNumber: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare paymentTrxId: string | null;
  /** SSLCommerz gateway fields (2026-12-16); tran_id = order id. */
  @Column({ type: DataType.STRING, allowNull: true }) declare gatewayTranId: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare gatewayValId: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare gatewayBankTranId: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare gatewayCardType: string | null;
  @Column({ type: DataType.STRING, allowNull: true }) declare gatewayStatus: string | null;
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "pending_payment" }) declare status: OrderStatus;
  @Column({ type: DataType.UUID, allowNull: true }) declare decidedBy: string | null;
  @Column({ type: DataType.DATE, allowNull: true }) declare decidedAt: Date | null;
}

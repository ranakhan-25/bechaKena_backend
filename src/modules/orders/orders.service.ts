import { offerOf } from "../../common/utils/shape";
import {
  BadRequestException, ForbiddenException, Injectable, NotFoundException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { Op } from "sequelize";
import { Role } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { normalisePhone } from "../../common/utils/phone";
import { Business } from "../../database/models/business.model";
import { Order } from "../../database/models/order.model";
import { Product } from "../../database/models/product.model";
import { User } from "../../database/models/user.model";
import { AccessService } from "../access/access.service";
import type { CreateOrderDto, PaymentNumbersDto } from "./dto/orders.dto";
import { SslcommerzService } from "./sslcommerz.service";

/**
 * Orders (user rule, 2026-12-16): customer buys from product
 * details; price/stock are server-side only. Payment is manual
 * bKash/Nagad TrxID verification (business number shown to the
 * customer, seller/employee verifies) unless gateway env keys
 * exist — no fake payment success either way.
 */
@Injectable()
export class OrdersService {
  constructor(
    private readonly access: AccessService,
    private readonly sslcommerz: SslcommerzService,
    @InjectModel(Order) private readonly orders: typeof Order,
    @InjectModel(Product) private readonly products: typeof Product,
    @InjectModel(Business) private readonly businesses: typeof Business,
    @InjectModel(User) private readonly users: typeof User,
  ) {}

  private shape(o: Order) {
    return {
      id: o.id, productId: o.productId, productName: o.productName,
      businessId: o.businessId, quantity: o.quantity,
      variantSize: o.variantSize, variantColour: o.variantColour,
      unitPrice: Number(o.unitPrice), totalPrice: Number(o.totalPrice),
      fulfilment: o.fulfilment, deliveryLocation: o.deliveryLocation,
      phone: o.phone, paymentMethod: o.paymentMethod,
      paymentSenderNumber: o.paymentSenderNumber,
      paymentTrxId: o.paymentTrxId, status: o.status,
      gatewayStatus: o.gatewayStatus, gatewayCardType: o.gatewayCardType,
      createdAt: new Date(o.get("createdAt") as Date).toISOString(),
    };
  }

  async create(user: AuthenticatedUser, dto: CreateOrderDto) {
    if (user.role !== Role.CUSTOMER)
      throw new ForbiddenException("শুধু ক্রেতা অর্ডার করতে পারবেন / Only customers can order");
    const phone = normalisePhone(dto.phone);
    if (!phone) throw new BadRequestException("সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)");
    if (dto.fulfilment === "delivery" && !dto.deliveryLocation?.trim())
      throw new BadRequestException("ডেলিভারির ঠিকানা/লোকেশন দিন / Enter delivery location");
    const product = await this.products.findOne({ where: { id: dto.productId, status: "active" } });
    if (!product) throw new NotFoundException("পণ্য পাওয়া যায়নি");
    if (product.stockQuantity < dto.quantity)
      throw new BadRequestException("পর্যাপ্ত স্টক নেই / Not enough stock");
    const business = product.businessId
      ? await this.businesses.findByPk(product.businessId) : null;
    const unitPrice = offerOf(product).effectivePrice;
    const hasTrx = Boolean(dto.paymentTrxId?.trim());
    if (dto.paymentMethod === "sslcommerz" && !this.sslcommerz.configured)
      throw new BadRequestException(
        "Online payment এখনো চালু হয়নি — manual bKash/Nagad TrxID দিয়ে অর্ডার করুন");
    const order = await this.orders.create({
      customerId: user.id, productId: product.id,
      businessId: product.businessId, sellerId: product.ownerId,
      productName: product.name, quantity: dto.quantity,
      variantSize: dto.variantSize?.trim() || null,
      variantColour: dto.variantColour?.trim() || null,
      unitPrice, totalPrice: unitPrice * dto.quantity,
      fulfilment: dto.fulfilment,
      deliveryLocation: dto.deliveryLocation?.trim() || null,
      phone, paymentMethod: dto.paymentMethod,
      paymentSenderNumber: dto.paymentSenderNumber?.trim() || null,
      paymentTrxId: dto.paymentTrxId?.trim() || null,
      status: dto.paymentMethod === "sslcommerz" ? "pending_payment"
        : hasTrx ? "pending_verification" : "pending_payment",
      gatewayTranId: dto.paymentMethod === "sslcommerz" ? undefined : null,
    } as never);
    if (dto.paymentMethod === "sslcommerz")
      await order.update({ gatewayTranId: order.id } as never);
    await product.update({ stockQuantity: product.stockQuantity - dto.quantity });
    await this.access.audit(user, "order.create", "order", order.id, null,
      { productId: product.id, quantity: dto.quantity, totalPrice: order.totalPrice });
    if (product.ownerId && dto.paymentMethod !== "sslcommerz")
      await this.access.notify(product.ownerId, "order_new", "নতুন অর্ডার এসেছে",
        `“${product.name}” × ${dto.quantity} — ${dto.paymentMethod === "bkash" ? "bKash" : "Nagad"} TrxID যাচাই করুন।`,
        "/dashboard/orders", { orderId: order.id });
    await this.access.notify(user.id, "order_created", "অর্ডার তৈরি হয়েছে",
      `“${product.name}” অর্ডারটি পেমেন্ট যাচাইয়ের অপেক্ষায় আছে।`,
      "/dashboard/orders", { orderId: order.id });
    if (dto.paymentMethod === "sslcommerz") {
      try {
        const customer = await this.users.findByPk(user.id);
        const session = await this.sslcommerz.createSession({
          orderId: order.id,
          amount: Number(order.totalPrice),
          productName: product.name,
          customerName: customer?.name ?? "Customer",
          customerEmail: user.email ?? "",
          customerPhone: phone,
          customerAddress: dto.deliveryLocation?.trim() || business?.location || "Bangladesh",
        });
        return {
          ...this.shape(order),
          businessName: business?.name ?? null,
          gatewayUrl: session.gatewayUrl,
          testMode: this.sslcommerz.testMode,
        };
      } catch (error) {
        // Session failed: release the reserved stock, fail the order.
        await order.update({ status: "failed", gatewayStatus: "SESSION_FAILED" } as never);
        await product.update({ stockQuantity: product.stockQuantity + dto.quantity });
        throw new BadRequestException(
          error instanceof Error ? error.message : "Online payment শুরু করা যায়নি");
      }
    }
    return {
      ...this.shape(order),
      businessName: business?.name ?? null,
      paymentNumber: dto.paymentMethod === "bkash"
        ? business?.bkashNumber ?? null : business?.nagadNumber ?? null,
    };
  }

  /** Checkout payment options: SSLCommerz availability + test mode. */
  paymentOptions() {
    return {
      sslcommerz: this.sslcommerz.configured,
      testMode: this.sslcommerz.testMode,
      sandbox: this.sslcommerz.isSandbox,
    };
  }

  /**
   * SSLCommerz success/fail/cancel/IPN (2026-12-16). The redirect
   * is never trusted: success/IPN run the Order Validation API
   * with val_id and only VALID/VALIDATED + amount + currency BDT
   * + tran_id match confirms. Idempotent: an already-confirmed or
   * already-failed/cancelled order is left untouched, so a
   * repeated IPN never double-counts or restores stock twice.
   */
  async sslcommerzCallback(
    kind: "success" | "fail" | "cancel" | "ipn",
    body: Record<string, string | undefined>,
  ): Promise<{ orderId: string; result: "success" | "fail" | "cancel" }> {
    const orderId = body.tran_id || body.value_a || "";
    const order = orderId ? await this.orders.findByPk(orderId) : null;
    if (!order) return { orderId, result: "fail" };
    if (["confirmed", "packed", "delivered"].includes(order.status))
      return { orderId, result: "success" };
    if (["failed", "cancelled", "rejected"].includes(order.status))
      return { orderId, result: order.status === "cancelled" ? "cancel" : "fail" };

    if (kind === "fail" || kind === "cancel") {
      await this.failGatewayOrder(order, kind === "cancel" ? "cancelled" : "failed",
        (body.status || kind).toUpperCase());
      return { orderId, result: kind };
    }

    const valId = body.val_id;
    const validation = valId ? await this.sslcommerz.validate(valId) : null;
    const valid = validation &&
      ["VALID", "VALIDATED"].includes(validation.status) &&
      validation.currency === "BDT" &&
      validation.tranId === order.id &&
      Math.abs(validation.amount - Number(order.totalPrice)) < 0.01;
    if (!valid) {
      if (kind === "success")
        await this.failGatewayOrder(order, "failed", validation?.status || "INVALID");
      return { orderId, result: "fail" };
    }
    await order.update({
      status: "confirmed",
      gatewayValId: valId,
      gatewayBankTranId: validation.bankTranId,
      gatewayCardType: validation.cardType,
      gatewayStatus: validation.status,
      decidedAt: new Date(),
    } as never);
    await this.access.audit(
      { id: order.customerId, role: "CUSTOMER" }, "order.sslcommerz_paid",
      "order", order.id, null,
      { valId, bankTranId: validation.bankTranId, cardType: validation.cardType });
    if (order.sellerId)
      await this.access.notify(order.sellerId, "order_new", "নতুন অর্ডার — online payment হয়েছে",
        `“${order.productName}” × ${order.quantity} — SSLCommerz payment নিশ্চিত হয়েছে।`,
        "/dashboard/orders", { orderId: order.id });
    await this.access.notify(order.customerId, "order_decision", "Payment সফল হয়েছে",
      `“${order.productName}” অর্ডারের online payment নিশ্চিত হয়েছে।`,
      "/dashboard/orders", { orderId: order.id });
    return { orderId, result: "success" };
  }

  private async failGatewayOrder(
    order: Order, status: "failed" | "cancelled", gatewayStatus: string,
  ) {
    await order.update({ status, gatewayStatus, decidedAt: new Date() } as never);
    const product = await this.products.findByPk(order.productId);
    if (product)
      await product.update({ stockQuantity: product.stockQuantity + order.quantity });
    await this.access.audit(
      { id: order.customerId, role: "CUSTOMER" }, `order.sslcommerz_${status}`,
      "order", order.id, null, { gatewayStatus });
    await this.access.notify(order.customerId, "order_decision",
      status === "cancelled" ? "Payment বাতিল হয়েছে" : "Payment হয়নি",
      `“${order.productName}” অর্ডারের online payment ${status === "cancelled" ? "বাতিল" : "সম্পন্ন"} হয়নি। আবার চেষ্টা করতে পারেন।`,
      "/dashboard/orders", { orderId: order.id });
  }

  /** Customer: own. Seller/employee: own-shop. Admin: all.
   *  Search/filter/pagination backend-side, default 5/page. */
  async mine(user: AuthenticatedUser, q: {
    page?: number; perPage?: number; search?: string; status?: string; payment?: string;
  } = {}) {
    const sellerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const where: Record<string, unknown> = user.role === Role.ADMIN ? {}
      : (user.role === Role.SHOPKEEPER || user.role === Role.EMPLOYEE)
        ? { [Op.or as never]: [{ sellerId }, { customerId: user.id }] }
        : { customerId: user.id };
    if (q.status) where.status = q.status;
    if (q.payment) where.paymentMethod = q.payment;
    if (q.search) where[Op.or as never] = [
      { productName: { [Op.iLike]: `%${q.search}%` } },
      { phone: { [Op.iLike]: `%${q.search}%` } },
      { paymentTrxId: { [Op.iLike]: `%${q.search}%` } },
    ];
    const perPage = [5, 10, 20, 50].includes(Number(q.perPage)) ? Number(q.perPage) : 5;
    const page = Math.max(1, Number(q.page) || 1);
    const { rows, count } = await this.orders.findAndCountAll({
      where, order: [["createdAt", "DESC"]], limit: perPage, offset: (page - 1) * perPage,
    });
    const items = [];
    for (const o of rows) {
      const [customer, product] = await Promise.all([
        this.users.findByPk(o.customerId), this.products.findByPk(o.productId),
      ]);
      items.push({
        ...this.shape(o),
        customerName: customer?.name ?? null,
        productImage: product?.images?.[0] ?? null,
      });
    }
    return { items, total: count, page, perPage };
  }

  /** Single order details page — same scope as mine(). */
  async details(user: AuthenticatedUser, id: string) {
    const sellerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const where: Record<string, unknown> = user.role === Role.ADMIN ? { id }
      : (user.role === Role.SHOPKEEPER || user.role === Role.EMPLOYEE)
        ? { id, [Op.or as never]: [{ sellerId }, { customerId: user.id }] }
        : { id, customerId: user.id };
    const order = await this.orders.findOne({ where });
    if (!order) throw new NotFoundException("অর্ডার পাওয়া যায়নি");
    const [customer, product, business] = await Promise.all([
      this.users.findByPk(order.customerId),
      this.products.findByPk(order.productId),
      order.businessId ? this.businesses.findByPk(order.businessId) : null,
    ]);
    return {
      ...this.shape(order),
      customerName: customer?.name ?? null,
      productImage: product?.images?.[0] ?? null,
      businessName: business?.name ?? null,
    };
  }

  /** Status flow confirm -> packed -> delivered / cancelled. */
  async setStatus(user: AuthenticatedUser, id: string, status: string) {
    const allowed = ["packed", "delivered", "cancelled"];
    if (!allowed.includes(status)) throw new BadRequestException("ভুল status");
    const sellerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const order = await this.orders.findOne({
      where: user.role === Role.ADMIN ? { id } : { id, sellerId },
    });
    if (!order) throw new NotFoundException("অর্ডার পাওয়া যায়নি");
    if (["delivered", "rejected", "cancelled"].includes(order.status))
      throw new BadRequestException("এই অর্ডার শেষ হয়ে গেছে");
    await order.update({ status: status as never, decidedBy: user.id, decidedAt: new Date() });
    if (status === "cancelled") {
      const product = await this.products.findByPk(order.productId);
      if (product) await product.update({ stockQuantity: product.stockQuantity + order.quantity });
    }
    await this.access.audit(user, `order.${status}`, "order", order.id, null, { status });
    await this.access.notify(order.customerId, "order_decision", "অর্ডারের অবস্থা বদলেছে",
      `“${order.productName}” অর্ডারের অবস্থা এখন: ${status}`, "/dashboard/orders", { orderId: order.id });
    return this.shape(order);
  }

  /** Seller/employee verifies the TrxID and confirms or rejects. */
  async decide(user: AuthenticatedUser, id: string, decision: "confirm" | "reject") {
    const sellerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const order = await this.orders.findOne({ where: { id, sellerId } });
    if (!order) throw new NotFoundException("অর্ডার পাওয়া যায়নি");
    if (order.status !== "pending_verification" && order.status !== "pending_payment")
      throw new BadRequestException("এই অর্ডারের সিদ্ধান্ত আগেই হয়েছে");
    if (decision === "confirm" && !order.paymentTrxId)
      throw new BadRequestException("TrxID ছাড়া পেমেন্ট নিশ্চিত করা যাবে না");
    await order.update({
      status: decision === "confirm" ? "confirmed" : "rejected",
      decidedBy: user.id, decidedAt: new Date(),
    });
    if (decision === "reject") {
      const product = await this.products.findByPk(order.productId);
      if (product)
        await product.update({ stockQuantity: product.stockQuantity + order.quantity });
    }
    await this.access.audit(user, `order.${decision}`, "order", order.id, null,
      { status: order.status });
    await this.access.notify(order.customerId, "order_decision",
      decision === "confirm" ? "অর্ডার নিশ্চিত হয়েছে" : "অর্ডার বাতিল হয়েছে",
      `“${order.productName}” অর্ডারটি ${decision === "confirm" ? "নিশ্চিত" : "বাতিল"} করা হয়েছে।`,
      "/dashboard/orders", { orderId: order.id });
    return this.shape(order);
  }

  /** Owner sets the business bKash/Nagad numbers shown at checkout. */
  async setPaymentNumbers(user: AuthenticatedUser, businessId: string, dto: PaymentNumbersDto) {
    const business = await this.businesses.findOne({ where: { id: businessId, ownerId: user.id } });
    if (!business) throw new NotFoundException("ব্যবসাটি পাওয়া যায়নি");
    const clean = (v?: string) => {
      if (v === undefined) return undefined;
      const trimmed = v.trim();
      if (!trimmed) return null;
      const phone = normalisePhone(trimmed);
      if (!phone) throw new BadRequestException("সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)");
      return phone;
    };
    await business.update({
      bkashNumber: clean(dto.bkashNumber) ?? business.bkashNumber,
      nagadNumber: clean(dto.nagadNumber) ?? business.nagadNumber,
    } as never);
    return { id: business.id, bkashNumber: business.bkashNumber, nagadNumber: business.nagadNumber };
  }
}

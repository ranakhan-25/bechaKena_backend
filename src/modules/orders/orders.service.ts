import {
  BadRequestException, ForbiddenException, Injectable, NotFoundException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { Role } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { normalisePhone } from "../../common/utils/phone";
import { Business } from "../../database/models/business.model";
import { Order } from "../../database/models/order.model";
import { Product } from "../../database/models/product.model";
import { AccessService } from "../access/access.service";
import type { CreateOrderDto, PaymentNumbersDto } from "./dto/orders.dto";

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
    @InjectModel(Order) private readonly orders: typeof Order,
    @InjectModel(Product) private readonly products: typeof Product,
    @InjectModel(Business) private readonly businesses: typeof Business,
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
    const unitPrice = Number(product.retailPrice);
    const hasTrx = Boolean(dto.paymentTrxId?.trim());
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
      status: hasTrx ? "pending_verification" : "pending_payment",
    } as never);
    await product.update({ stockQuantity: product.stockQuantity - dto.quantity });
    await this.access.audit(user, "order.create", "order", order.id, null,
      { productId: product.id, quantity: dto.quantity, totalPrice: order.totalPrice });
    if (product.ownerId)
      await this.access.notify(product.ownerId, "order_new", "নতুন অর্ডার এসেছে",
        `“${product.name}” × ${dto.quantity} — ${dto.paymentMethod === "bkash" ? "bKash" : "Nagad"} TrxID যাচাই করুন।`,
        "/dashboard/orders", { orderId: order.id });
    await this.access.notify(user.id, "order_created", "অর্ডার তৈরি হয়েছে",
      `“${product.name}” অর্ডারটি পেমেন্ট যাচাইয়ের অপেক্ষায় আছে।`,
      "/dashboard/orders", { orderId: order.id });
    return {
      ...this.shape(order),
      businessName: business?.name ?? null,
      paymentNumber: dto.paymentMethod === "bkash"
        ? business?.bkashNumber ?? null : business?.nagadNumber ?? null,
    };
  }

  /** Customer: own orders. Seller/employee: own-shop orders. */
  async mine(user: AuthenticatedUser) {
    const where = user.role === Role.CUSTOMER
      ? { customerId: user.id }
      : user.role === Role.EMPLOYEE && user.sellerId
        ? { sellerId: user.sellerId }
        : { sellerId: user.id };
    const rows = await this.orders.findAll({ where, order: [["createdAt", "DESC"]] });
    return { items: rows.map((o) => this.shape(o)) };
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

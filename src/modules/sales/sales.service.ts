import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { Op } from "sequelize";
import { Role } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { Order } from "../../database/models/order.model";
import { Product } from "../../database/models/product.model";
import { Sale } from "../../database/models/sale.model";
import { User } from "../../database/models/user.model";
import { AccessService } from "../access/access.service";
import { BakiService } from "../baki/baki.service";
import type { CreateSaleDto } from "./dto/sales.dto";

export interface SaleRow {
  id: string; source: "counter" | "online"; productId: string; productName: string;
  productImage: string | null; quantity: number; totalPrice: number;
  buyerName: string | null; location: string | null; paymentMethod: string;
  paymentTrxId: string | null; createdByName: string | null; createdAt: string;
}

/**
 * বিক্রি (user rule, 2026-12-16): counter sale entries plus
 * delivered online orders in ONE list, day/month/year summary.
 * Stock decreases on counter sale; append-only + audit.
 */
@Injectable()
export class SalesService {
  constructor(
    private readonly access: AccessService,
    private readonly baki: BakiService,
    @InjectModel(Sale) private readonly sales: typeof Sale,
    @InjectModel(Order) private readonly orders: typeof Order,
    @InjectModel(Product) private readonly products: typeof Product,
    @InjectModel(User) private readonly users: typeof User,
  ) {}

  private sellerScope(user: AuthenticatedUser) {
    return user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
  }

  async create(user: AuthenticatedUser, dto: CreateSaleDto) {
    const sellerId = this.sellerScope(user);
    const created: Sale[] = [];
    for (const item of dto.items) {
      const product = await this.products.findOne({
        where: user.role === Role.ADMIN ? { id: item.productId } : { id: item.productId, ownerId: sellerId },
      });
      if (!product) throw new NotFoundException("পণ্যটি পাওয়া যায়নি");
      if (product.stockQuantity < item.quantity)
        throw new BadRequestException(`“${product.name}” stock যথেষ্ট নয়`);
      const unitPrice = item.unitPrice ?? Number(product.retailPrice);
      const sale = await this.sales.create({
        sellerId, businessId: product.businessId, productId: product.id,
        productName: product.name, quantity: item.quantity,
        unitPrice, totalPrice: unitPrice * item.quantity,
        buyerName: dto.buyerName ?? null, buyerPhone: dto.buyerPhone ?? null,
        paymentMethod: dto.paymentMethod, createdBy: user.id, createdByName: null,
      } as never);
      await product.update({ stockQuantity: product.stockQuantity - item.quantity });
      await this.access.audit(user, "sale.create", "sale", sale.id, null,
        { productId: product.id, quantity: item.quantity, paymentMethod: dto.paymentMethod });
      if (dto.paymentMethod === "baki") {
        await this.baki.recordSaleDue(sellerId, dto.buyerName ?? null, dto.buyerPhone ?? null,
          unitPrice * item.quantity, product.name);
      }
      created.push(sale);
    }
    return { items: created.map((s) => ({ id: s.id, productName: s.productName, totalPrice: Number(s.totalPrice) })) };
  }

  async list(user: AuthenticatedUser, q: {
    page?: number; perPage?: number; search?: string; payment?: string; period?: string;
  } = {}) {
    const sellerId = this.sellerScope(user);
    const since = q.period === "today" ? startOfDay()
      : q.period === "month" ? startOfMonth()
      : q.period === "year" ? startOfYear() : null;
    const dateWhere = since ? { createdAt: { [Op.gte]: since } } : {};
    const [counter, online] = await Promise.all([
      this.sales.findAll({
        where: { ...(user.role === Role.ADMIN ? {} : { sellerId }), ...dateWhere },
        order: [["createdAt", "DESC"]],
      }),
      this.orders.findAll({
        where: {
          status: "delivered",
          ...(user.role === Role.ADMIN ? {} : { sellerId }), ...dateWhere,
        },
        order: [["createdAt", "DESC"]],
      }),
    ]);
    let rows: SaleRow[] = [];
    for (const s of counter) {
      const product = await this.products.findByPk(s.productId);
      rows.push({
        id: s.id, source: "counter", productId: s.productId, productName: s.productName,
        productImage: product?.images?.[0] ?? null, quantity: s.quantity,
        totalPrice: Number(s.totalPrice), buyerName: s.buyerName, location: null,
        paymentMethod: s.paymentMethod, paymentTrxId: null,
        createdByName: s.createdByName,
        createdAt: new Date(s.get("createdAt") as Date).toISOString(),
      });
    }
    for (const o of online) {
      const [customer, product] = await Promise.all([
        this.users.findByPk(o.customerId), this.products.findByPk(o.productId),
      ]);
      rows.push({
        id: o.id, source: "online", productId: o.productId, productName: o.productName,
        productImage: product?.images?.[0] ?? null, quantity: o.quantity,
        totalPrice: Number(o.totalPrice), buyerName: customer?.name ?? null,
        location: o.deliveryLocation, paymentMethod: o.paymentMethod,
        paymentTrxId: o.paymentTrxId, createdByName: null,
        createdAt: new Date(o.get("createdAt") as Date).toISOString(),
      });
    }
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (q.payment) rows = rows.filter((r) => r.paymentMethod === q.payment);
    if (q.search) {
      const needle = q.search.toLowerCase();
      rows = rows.filter((r) =>
        r.productName.toLowerCase().includes(needle)
        || (r.buyerName ?? "").toLowerCase().includes(needle));
    }
    const summary = {
      today: summarise(rows, startOfDay()),
      month: summarise(rows, startOfMonth()),
      year: summarise(rows, startOfYear()),
    };
    const perPage = [5, 10, 20, 50].includes(Number(q.perPage)) ? Number(q.perPage) : 5;
    const page = Math.max(1, Number(q.page) || 1);
    return {
      items: rows.slice((page - 1) * perPage, page * perPage),
      total: rows.length, page, perPage, summary,
    };
  }

  /** Single sale details page — counter sale or delivered online
   *  order, same seller scope as list(). */
  async details(user: AuthenticatedUser, id: string): Promise<SaleRow> {
    const sellerId = this.sellerScope(user);
    const scope = user.role === Role.ADMIN ? {} : { sellerId };
    const sale = await this.sales.findOne({ where: { id, ...scope } });
    if (sale) {
      const product = await this.products.findByPk(sale.productId);
      return {
        id: sale.id, source: "counter", productId: sale.productId,
        productName: sale.productName, productImage: product?.images?.[0] ?? null,
        quantity: sale.quantity, totalPrice: Number(sale.totalPrice),
        buyerName: sale.buyerName, location: null,
        paymentMethod: sale.paymentMethod, paymentTrxId: null,
        createdByName: sale.createdByName,
        createdAt: new Date(sale.get("createdAt") as Date).toISOString(),
      };
    }
    const order = await this.orders.findOne({
      where: { id, status: "delivered", ...scope },
    });
    if (!order) throw new NotFoundException("বিক্রিটি পাওয়া যায়নি");
    const [customer, product] = await Promise.all([
      this.users.findByPk(order.customerId), this.products.findByPk(order.productId),
    ]);
    return {
      id: order.id, source: "online", productId: order.productId,
      productName: order.productName, productImage: product?.images?.[0] ?? null,
      quantity: order.quantity, totalPrice: Number(order.totalPrice),
      buyerName: customer?.name ?? null, location: order.deliveryLocation,
      paymentMethod: order.paymentMethod, paymentTrxId: order.paymentTrxId,
      createdByName: null,
      createdAt: new Date(order.get("createdAt") as Date).toISOString(),
    };
  }
}

function startOfDay() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function startOfMonth() { const d = startOfDay(); d.setDate(1); return d; }
function startOfYear() { const d = startOfMonth(); d.setMonth(0); return d; }
function summarise(rows: SaleRow[], since: Date) {
  const inRange = rows.filter((r) => new Date(r.createdAt) >= since);
  return {
    products: inRange.reduce((sum, r) => sum + r.quantity, 0),
    amount: inRange.reduce((sum, r) => sum + r.totalPrice, 0),
  };
}

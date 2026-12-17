import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { Op } from "sequelize";
import { Role } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { BakiCustomer } from "../../database/models/baki-customer.model";
import { BakiEntry } from "../../database/models/baki-entry.model";
import { Business } from "../../database/models/business.model";
import { Order } from "../../database/models/order.model";
import { Product } from "../../database/models/product.model";
import { AccessService } from "../access/access.service";
import type { CreateBakiCustomerDto, CreateBakiEntryDto, UpdateBakiCustomerDto } from "./dto/baki.dto";

/**
 * ক্রেতার বাকির খাতা (user rule, 2026-12-16): append-only ledger,
 * seller-scoped; customer sees own হিসাব and can flag "ভুল আছে";
 * customer-details update only with baki.customer.update
 * (default OFF, admin per-user tick) or admin.
 */
@Injectable()
export class BakiService {
  constructor(
    private readonly access: AccessService,
    @InjectModel(BakiCustomer) private readonly customers: typeof BakiCustomer,
    @InjectModel(BakiEntry) private readonly entries: typeof BakiEntry,
    @InjectModel(Order) private readonly orders: typeof Order,
    @InjectModel(Business) private readonly businesses: typeof Business,
    @InjectModel(Product) private readonly products: typeof Product,
  ) {}

  private scope(user: AuthenticatedUser) {
    return user.role === Role.ADMIN ? {}
      : { sellerId: user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id };
  }

  private async balance(customerId: string) {
    const last = await this.entries.findOne({
      where: { bakiCustomerId: customerId }, order: [["createdAt", "DESC"]],
    });
    return last ? Number(last.balanceAfter) : 0;
  }

  async listCustomers(user: AuthenticatedUser, q: {
    page?: number; perPage?: number; search?: string; filter?: string;
  } = {}) {
    const rows = await this.customers.findAll({
      where: this.scope(user), order: [["createdAt", "DESC"]],
    });
    let items = [];
    for (const customer of rows) {
      const last = await this.entries.findOne({
        where: { bakiCustomerId: customer.id }, order: [["createdAt", "DESC"]],
      });
      items.push({
        id: customer.id, name: customer.name, phone: customer.phone,
        location: customer.location, imageUrl: customer.imageUrl,
        balance: last ? Number(last.balanceAfter) : 0,
        lastTransactionAt: last ? new Date(last.createdAt).toISOString() : null,
      });
    }
    if (q.filter === "due") items = items.filter((i) => i.balance > 0);
    if (q.filter === "cleared") items = items.filter((i) => i.balance <= 0);
    if (q.search) {
      const needle = q.search.toLowerCase();
      items = items.filter((i) =>
        i.name.toLowerCase().includes(needle) || (i.phone ?? "").includes(needle));
    }
    const perPage = [5, 10, 20, 50].includes(Number(q.perPage)) ? Number(q.perPage) : 5;
    const page = Math.max(1, Number(q.page) || 1);
    return {
      items: items.slice((page - 1) * perPage, page * perPage),
      total: items.length, page, perPage,
      summary: {
        totalDue: items.reduce((s, i) => s + Math.max(0, i.balance), 0),
        customersWithDue: items.filter((i) => i.balance > 0).length,
      },
      canUpdateDetails: user.role === Role.ADMIN
        || (user.permissions ?? []).includes("baki.customer.update"),
    };
  }

  async createCustomer(user: AuthenticatedUser, dto: CreateBakiCustomerDto) {
    const sellerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const customer = await this.customers.create({
      sellerId, name: dto.name, phone: dto.phone ?? null, location: dto.location ?? null,
    } as never);
    await this.access.audit(user, "baki.customer.create", "baki_customer", customer.id, null, {});
    return { id: customer.id, name: customer.name };
  }

  async customerDetails(user: AuthenticatedUser, id: string) {
    const customer = await this.customers.findOne({ where: { id, ...this.scope(user) } });
    if (!customer) throw new NotFoundException("ক্রেতা পাওয়া যায়নি");
    const entries = await this.entries.findAll({
      where: { bakiCustomerId: id }, order: [["createdAt", "DESC"]],
    });
    return {
      id: customer.id, name: customer.name, phone: customer.phone,
      location: customer.location, imageUrl: customer.imageUrl,
      balance: await this.balance(id),
      canUpdateDetails: user.role === Role.ADMIN
        || (user.permissions ?? []).includes("baki.customer.update"),
      entries: entries.map((e) => ({
        id: e.id, type: e.type, amount: Number(e.amount),
        balanceAfter: Number(e.balanceAfter), description: e.description,
        flagged: e.flagged, createdAt: new Date(e.createdAt).toISOString(),
      })),
    };
  }

  async updateCustomer(user: AuthenticatedUser, id: string, dto: UpdateBakiCustomerDto) {
    if (user.role !== Role.ADMIN && !(user.permissions ?? []).includes("baki.customer.update"))
      throw new ForbiddenException(
        "ক্রেতার details update-এর permission নেই — admin-কে বলুন tick দিতে / No permission to update customer details");
    const customer = await this.customers.findOne({ where: { id, ...this.scope(user) } });
    if (!customer) throw new NotFoundException("ক্রেতা পাওয়া যায়নি");
    await customer.update({
      ...(dto.name ? { name: dto.name } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      ...(dto.location !== undefined ? { location: dto.location } : {}),
    });
    await this.access.audit(user, "baki.customer.update", "baki_customer", id, null, { ...dto });
    return { id, name: customer.name, phone: customer.phone, location: customer.location };
  }

  async addEntry(user: AuthenticatedUser, id: string, dto: CreateBakiEntryDto) {
    const customer = await this.customers.findOne({ where: { id, ...this.scope(user) } });
    if (!customer) throw new NotFoundException("ক্রেতা পাওয়া যায়নি");
    const before = await this.balance(id);
    const delta = dto.type === "payment" ? -dto.amount : dto.amount;
    const entry = await this.entries.create({
      bakiCustomerId: id, sellerId: customer.sellerId, type: dto.type,
      amount: dto.amount, balanceAfter: before + delta,
      description: dto.description ?? null, createdBy: user.id,
    } as never);
    await this.access.audit(user, `baki.${dto.type}`, "baki_entry", entry.id, null,
      { amount: dto.amount, balanceAfter: before + delta });
    return { id: entry.id, balanceAfter: before + delta };
  }

  private async buildMyAccountData(user: AuthenticatedUser) {
    const customerOr = [
      { customerUserId: user.id },
      ...(user.phone ? [{ phone: user.phone }] : []),
    ];
    const [bakiCustomers, buyerOrders] = await Promise.all([
      this.customers.findAll({ where: { [Op.or]: customerOr }, order: [["createdAt", "DESC"]] }),
      this.orders.findAll({ where: { customerId: user.id }, order: [["createdAt", "DESC"]] }),
    ]);

    const sellerIds = [...new Set([
      ...bakiCustomers.map((c) => c.sellerId),
      ...buyerOrders.map((o) => o.sellerId).filter((x): x is string => Boolean(x)),
    ])];
    const businessIds = [...new Set(
      buyerOrders.map((o) => o.businessId).filter((x): x is string => Boolean(x)),
    )];
    const productIds = [...new Set(buyerOrders.map((o) => o.productId))];

    const [bizRows, productRows, entryRows] = await Promise.all([
      sellerIds.length || businessIds.length
        ? this.businesses.findAll({
            where: {
              [Op.or]: [
                ...(businessIds.length ? [{ id: { [Op.in]: businessIds } }] : []),
                ...(sellerIds.length ? [{ ownerId: { [Op.in]: sellerIds } }] : []),
              ],
            },
          })
        : Promise.resolve([]),
      productIds.length
        ? this.products.findAll({ where: { id: { [Op.in]: productIds } } })
        : Promise.resolve([]),
      bakiCustomers.length
        ? this.entries.findAll({
            where: { bakiCustomerId: { [Op.in]: bakiCustomers.map((c) => c.id) } },
            order: [["createdAt", "DESC"]],
          })
        : Promise.resolve([]),
    ]);

    const bizById = new Map(bizRows.map((b) => [b.id, b]));
    const bizByOwner = new Map(
      bizRows.filter((b) => b.ownerId).map((b) => [b.ownerId as string, b]),
    );
    const productById = new Map(productRows.map((p) => [p.id, p]));
    const entriesByCustomer = new Map<string, BakiEntry[]>();
    for (const e of entryRows) {
      const list = entriesByCustomer.get(e.bakiCustomerId) ?? [];
      list.push(e);
      entriesByCustomer.set(e.bakiCustomerId, list);
    }

    const inactiveStatuses = new Set(["rejected", "cancelled", "failed"]);
    const mappedOrders = buyerOrders.map((o) => {
      const biz = (o.businessId ? bizById.get(o.businessId) : undefined)
        ?? (o.sellerId ? bizByOwner.get(o.sellerId) : undefined);
      const prod = productById.get(o.productId);
      const unitPrice = Number(o.unitPrice);
      const totalPrice = Number(o.totalPrice);
      const listPrice = prod ? Number(prod.retailPrice) : unitPrice;
      return {
        id: o.id,
        productId: o.productId,
        productName: o.productName,
        productImageUrl: prod?.images?.[0] ?? null,
        businessId: biz?.id ?? o.businessId ?? null,
        businessName: biz?.name ?? "দোকান",
        sellerId: o.sellerId,
        quantity: o.quantity,
        unitPrice,
        listPrice,
        totalPrice,
        paymentMethod: o.paymentMethod,
        status: o.status,
        fulfilment: o.fulfilment,
        deliveryLocation: o.deliveryLocation,
        createdAt: new Date(o.createdAt).toISOString(),
      };
    });

    type BizAgg = {
      id: string;
      bakiCustomerId: string | null;
      businessId: string | null;
      sellerId: string | null;
      businessName: string;
      businessLocation: string | null;
      businessImageUrl: string | null;
      orderCount: number;
      totalSpent: number;
      bakiBalance: number;
      dueToShop: number;
      receivableFromShop: number;
      lastTransactionAt: string | null;
      entries: Array<{
        id: string;
        type: string;
        amount: number;
        balanceAfter: number;
        description: string | null;
        flagged: boolean;
        createdAt: string;
      }>;
    };
    const bizMap = new Map<string, BizAgg>();
    const ensureBiz = (businessId: string | null, sellerId: string | null, bakiCustomerId: string | null) => {
      const biz = (businessId ? bizById.get(businessId) : undefined)
        ?? (sellerId ? bizByOwner.get(sellerId) : undefined);
      const key = biz?.id ?? businessId ?? sellerId ?? bakiCustomerId ?? "unknown";
      let agg = bizMap.get(key);
      if (!agg) {
        agg = {
          id: bakiCustomerId ?? `biz-${key}`,
          bakiCustomerId,
          businessId: biz?.id ?? businessId,
          sellerId: sellerId ?? biz?.ownerId ?? null,
          businessName: biz?.name ?? "দোকান",
          businessLocation: biz?.location ?? null,
          businessImageUrl: biz?.imageUrl ?? null,
          orderCount: 0,
          totalSpent: 0,
          bakiBalance: 0,
          dueToShop: 0,
          receivableFromShop: 0,
          lastTransactionAt: null,
          entries: [],
        };
        bizMap.set(key, agg);
      } else if (bakiCustomerId && !agg.bakiCustomerId) {
        agg.bakiCustomerId = bakiCustomerId;
        agg.id = bakiCustomerId;
      }
      return agg;
    };

    for (const c of bakiCustomers) {
      const agg = ensureBiz(null, c.sellerId, c.id);
      const cEntries = entriesByCustomer.get(c.id) ?? [];
      const balance = cEntries[0] ? Number(cEntries[0].balanceAfter) : 0;
      agg.bakiBalance += balance;
      agg.dueToShop = Math.max(0, agg.bakiBalance);
      agg.receivableFromShop = Math.max(0, -agg.bakiBalance);
      const mapped = cEntries.map((e) => ({
        id: e.id,
        type: e.type,
        amount: Number(e.amount),
        balanceAfter: Number(e.balanceAfter),
        description: e.description,
        flagged: e.flagged,
        createdAt: new Date(e.createdAt).toISOString(),
      }));
      agg.entries.push(...mapped);
      const latest = mapped[0]?.createdAt ?? null;
      if (latest && (!agg.lastTransactionAt || latest > agg.lastTransactionAt)) {
        agg.lastTransactionAt = latest;
      }
    }

    for (const o of mappedOrders) {
      const agg = ensureBiz(o.businessId, o.sellerId, null);
      if (!inactiveStatuses.has(o.status)) {
        agg.orderCount += 1;
        agg.totalSpent += o.totalPrice;
      }
      if (!agg.lastTransactionAt || o.createdAt > agg.lastTransactionAt) {
        agg.lastTransactionAt = o.createdAt;
      }
    }

    const businesses = [...bizMap.values()].sort((a, b) =>
      (b.lastTransactionAt ?? "").localeCompare(a.lastTransactionAt ?? ""),
    );
    const activeOrders = mappedOrders.filter((o) => !inactiveStatuses.has(o.status));
    const totalDueToShops = businesses.reduce((s, b) => s + b.dueToShop, 0);
    const totalReceivableFromShops = businesses.reduce((s, b) => s + b.receivableFromShop, 0);
    const allEntries = businesses
      .flatMap((b) => b.entries.map((e) => ({ ...e, businessName: b.businessName })))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const startOfYear = new Date(now.getFullYear(), 0, 1).getTime();
    let todaySpent = 0;
    let monthSpent = 0;
    let yearSpent = 0;
    for (const o of activeOrders) {
      const ts = new Date(o.createdAt).getTime();
      if (ts >= startOfYear) yearSpent += o.totalPrice;
      if (ts >= startOfMonth) monthSpent += o.totalPrice;
      if (ts >= startOfDay) todaySpent += o.totalPrice;
    }

    return {
      balance: totalDueToShops - totalReceivableFromShops,
      summary: {
        totalOrders: activeOrders.length,
        totalSpent: activeOrders.reduce((s, o) => s + o.totalPrice, 0),
        todaySpent,
        monthSpent,
        yearSpent,
        totalDueToShops,
        totalReceivableFromShops,
        totalBusinesses: businesses.length,
      },
      businesses,
      orders: mappedOrders,
      entries: allEntries,
    };
  }

  /** ক্রেতার নিজের হিসাব: অর্ডারকৃত পণ্য, ব্যবসা-ভিত্তিক ব্যয়, পাওনা/বাকি ও "ভুল আছে" flag। */
  async myAccount(user: AuthenticatedUser) {
    return this.buildMyAccountData(user);
  }

  async myAccountDetails(user: AuthenticatedUser, id: string) {
    const data = await this.buildMyAccountData(user);
    if (id.startsWith("summary-")) {
      const summaryKind = id.slice("summary-".length);
      if (summaryKind === "spent" || summaryKind === "orders") {
        return {
          kind: "summary" as const,
          summaryKind,
          summary: data.summary,
          businesses: data.businesses.filter((b) => b.totalSpent > 0 || b.orderCount > 0),
          orders: data.orders,
        };
      }
      if (summaryKind === "due") {
        return {
          kind: "summary" as const,
          summaryKind,
          summary: data.summary,
          businesses: data.businesses.filter((b) => b.dueToShop > 0),
          orders: [],
        };
      }
      if (summaryKind === "receivable") {
        return {
          kind: "summary" as const,
          summaryKind,
          summary: data.summary,
          businesses: data.businesses.filter((b) => b.receivableFromShop > 0),
          orders: [],
        };
      }
    }
    if (id.startsWith("order-")) {
      const orderId = id.slice("order-".length);
      const order = data.orders.find((o) => o.id === orderId);
      if (!order) throw new NotFoundException("অর্ডার পাওয়া যায়নি");
      const business = data.businesses.find(
        (b) => (order.businessId && b.businessId === order.businessId)
          || (order.sellerId && b.sellerId === order.sellerId),
      ) ?? null;
      return { kind: "order" as const, order, business };
    }
    const business = data.businesses.find((b) => b.id === id || b.businessId === id);
    if (!business) throw new NotFoundException("হিসাব পাওয়া যায়নি");
    const orders = data.orders.filter(
      (o) => (business.businessId && o.businessId === business.businessId)
        || (business.sellerId && o.sellerId === business.sellerId),
    );
    return { kind: "business" as const, business, orders };
  }

  async flagEntry(user: AuthenticatedUser, entryId: string) {
    const entry = await this.entries.findByPk(entryId);
    if (!entry) throw new NotFoundException("Entry পাওয়া যায়নি");
    await entry.update({ flagged: true });
    await this.access.notify(entry.sellerId, "baki_flag", "বাকির হিসাবে ভুলের অভিযোগ",
      "ক্রেতা একটি বাকি entry-তে “ভুল আছে” flag করেছেন।", "/dashboard/baki", { entryId });
    return { id: entryId, flagged: true };
  }

  /** Counter sale on বাকি lands here (called from sales flow). */
  async recordSaleDue(sellerId: string, buyerName: string | null, buyerPhone: string | null,
    amount: number, description: string) {
    let customer = buyerPhone
      ? await this.customers.findOne({ where: { sellerId, phone: buyerPhone } })
      : null;
    if (!customer) {
      customer = await this.customers.create({
        sellerId, name: buyerName || "ক্রেতা", phone: buyerPhone,
      } as never);
    }
    const before = await this.balance(customer.id);
    await this.entries.create({
      bakiCustomerId: customer.id, sellerId, type: "due", amount,
      balanceAfter: before + amount, description,
    } as never);
  }
}

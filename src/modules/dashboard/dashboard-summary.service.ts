import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { Op } from "sequelize";
import { Role } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { BakiCustomer } from "../../database/models/baki-customer.model";
import { BakiEntry } from "../../database/models/baki-entry.model";
import { Business } from "../../database/models/business.model";
import { BusinessFollow } from "../../database/models/business-follow.model";
import { ContactMessage } from "../../database/models/contact-message.model";
import { Conversation } from "../../database/models/conversation.model";
import { Creditor } from "../../database/models/creditor.model";
import { CreditorEntry } from "../../database/models/creditor-entry.model";
import { Expense } from "../../database/models/expense.model";
import { Market } from "../../database/models/market.model";
import { Message } from "../../database/models/message.model";
import { Notification } from "../../database/models/notification.model";
import { Order } from "../../database/models/order.model";
import { Product } from "../../database/models/product.model";
import { Sale } from "../../database/models/sale.model";
import { User } from "../../database/models/user.model";
import { Wishlist } from "../../database/models/wishlist.model";

/**
 * Real dashboard summary (user bug, 2026-12-16): cards were
 * hardcoded "— / এখনো তথ্য নেই" placeholders never wired to any
 * API. This endpoint returns role-scoped real numbers (own data
 * server-side), 7/30-day sales series and recent orders /
 * notifications. Zero is a real 0, never a placeholder.
 */
@Injectable()
export class DashboardSummaryService {
  constructor(
    @InjectModel(Sale) private readonly sales: typeof Sale,
    @InjectModel(Order) private readonly orders: typeof Order,
    @InjectModel(Product) private readonly products: typeof Product,
    @InjectModel(BakiCustomer) private readonly bakiCustomers: typeof BakiCustomer,
    @InjectModel(BakiEntry) private readonly bakiEntries: typeof BakiEntry,
    @InjectModel(Creditor) private readonly creditors: typeof Creditor,
    @InjectModel(CreditorEntry) private readonly creditorEntries: typeof CreditorEntry,
    @InjectModel(Expense) private readonly expenses: typeof Expense,
    @InjectModel(User) private readonly users: typeof User,
    @InjectModel(Business) private readonly businesses: typeof Business,
    @InjectModel(Market) private readonly markets: typeof Market,
    @InjectModel(ContactMessage) private readonly complaints: typeof ContactMessage,
    @InjectModel(Notification) private readonly notifications: typeof Notification,
    @InjectModel(Wishlist) private readonly wishlists: typeof Wishlist,
    @InjectModel(BusinessFollow) private readonly follows: typeof BusinessFollow,
    @InjectModel(Conversation) private readonly conversations: typeof Conversation,
    @InjectModel(Message) private readonly messages: typeof Message,
  ) {}

  private startOfDay(offsetDays = 0) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - offsetDays);
    return d;
  }

  private async salesSeries(where: Record<string, unknown>, days: number) {
    const from = this.startOfDay(days - 1);
    const rows = await this.sales.findAll({
      where: { ...where, createdAt: { [Op.gte]: from } },
      attributes: ["totalPrice", "createdAt"],
    }).catch(() => []);
    const series: Array<{ date: string; amount: number }> = [];
    for (let i = days - 1; i >= 0; i--) {
      const day = this.startOfDay(i);
      const next = new Date(day); next.setDate(next.getDate() + 1);
      const amount = rows
        .filter((r) => {
          const at = new Date(r.get("createdAt") as Date);
          return at >= day && at < next;
        })
        .reduce((sum, r) => sum + Number(r.totalPrice), 0);
      series.push({ date: day.toISOString().slice(0, 10), amount });
    }
    return series;
  }

  private async unreadMessages(user: AuthenticatedUser) {
    const where: Record<string, unknown> =
      user.role === Role.CUSTOMER ? { customerId: user.id }
      : user.role === Role.ADMIN ? {}
      : { sellerId: user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id };
    const convs = await this.conversations.findAll({ where, attributes: ["id"] })
      .catch(() => []);
    if (!convs.length) return 0;
    const side = user.role === Role.CUSTOMER ? "BUSINESS" : "CUSTOMER";
    return this.messages.count({
      where: {
        conversationId: { [Op.in]: convs.map((c) => c.id) },
        senderSide: side, readAt: null,
      },
    }).catch(() => 0);
  }

  async summary(user: AuthenticatedUser) {
    const today = this.startOfDay();
    const sellerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const [unreadNotifications, unreadMessages, recentNotifications] = await Promise.all([
      this.notifications.count({ where: { userId: user.id, isRead: false } }).catch(() => 0),
      this.unreadMessages(user),
      this.notifications.findAll({
        where: { userId: user.id }, order: [["createdAt", "DESC"]], limit: 5,
      }).catch(() => []),
    ]);
    const base = {
      role: user.role,
      unreadNotifications, unreadMessages,
      recentNotifications: recentNotifications.map((n) => ({
        id: n.id, title: n.title, body: n.body, href: n.href, isRead: n.isRead,
        createdAt: new Date(n.get("createdAt") as Date).toISOString(),
      })),
    };

    if (user.role === Role.ADMIN) {
      const [users, businesses, products, markets, pendingBusinesses,
        pendingProducts, complaints, todayOrders, todaySales, series7, series30,
        recentOrders] = await Promise.all([
        this.users.count(), this.businesses.count(), this.products.count(),
        this.markets.count(),
        this.businesses.count({ where: { status: "pending" } }),
        this.products.count({ where: { status: "pending" } }),
        this.complaints.count({ where: { status: "new" } }).catch(() => 0),
        this.orders.count({ where: { createdAt: { [Op.gte]: today } } }),
        this.sales.sum("totalPrice", { where: { createdAt: { [Op.gte]: today } } }),
        this.salesSeries({}, 7), this.salesSeries({}, 30),
        this.orders.findAll({ order: [["createdAt", "DESC"]], limit: 5 }),
      ]);
      const roleRows = await this.users.findAll({ attributes: ["role"] }).catch(() => []);
      const roleTotals = new Map<string, number>();
      for (const r of roleRows) roleTotals.set(r.role, (roleTotals.get(r.role) ?? 0) + 1);
      return { ...base, stats: {
        users, businesses, products, markets, pendingBusinesses,
        pendingProducts, complaints, todayOrders,
        todaySales: Number(todaySales ?? 0),
      }, series7, series30, expenseSeries30: [],
        pie: [...roleTotals.entries()].map(([label, value]) => ({ label, value })),
        recentOrders: recentOrders.map((o) => this.shapeOrder(o)) };
    }

    if (user.role === Role.SHOPKEEPER || user.role === Role.EMPLOYEE) {
      const ownSalesWhere = user.role === Role.EMPLOYEE
        ? { sellerId, createdBy: user.id } : { sellerId };
      const [todaySales, pendingOrders, stockRows, bakiDue, todayExpenses,
        creditorDue, employees, followers, series7, series30, recentOrders,
        mySalary] = await Promise.all([
        this.sales.sum("totalPrice", {
          where: { ...ownSalesWhere, createdAt: { [Op.gte]: today } },
        }),
        this.orders.count({
          where: { sellerId, status: { [Op.in]: ["pending_payment", "pending_verification"] } },
        }),
        this.products.findAll({ where: { ownerId: sellerId }, attributes: ["stockQuantity"] }),
        this.ledgerBalance(this.bakiEntries, sellerId),
        this.expenses.sum("amount", { where: { sellerId, expenseDate: today.toISOString().slice(0, 10) } }).catch(() => 0),
        user.role === Role.SHOPKEEPER ? this.ledgerBalance(this.creditorEntries, sellerId) : Promise.resolve(0),
        this.users.count({ where: { sellerId, role: Role.EMPLOYEE, status: "active" } }),
        this.followerCount(sellerId),
        this.salesSeries(ownSalesWhere, 7), this.salesSeries(ownSalesWhere, 30),
        this.orders.findAll({
          where: { sellerId }, order: [["createdAt", "DESC"]], limit: 5,
        }),
        user.role === Role.EMPLOYEE
          ? this.users.findByPk(user.id).then((u) => Number(u?.salary ?? 0))
          : Promise.resolve(0),
      ]);
      return { ...base, stats: {
        todaySales: Number(todaySales ?? 0),
        pendingOrders,
        totalStock: stockRows.reduce((s, p) => s + p.stockQuantity, 0),
        stockOut: stockRows.filter((p) => p.stockQuantity <= 0).length,
        products: stockRows.length,
        totalBaki: bakiDue,
        todayExpenses: Number(todayExpenses ?? 0),
        totalCreditor: creditorDue,
        employees, followers, mySalary,
      }, series7, series30,
        expenseSeries30: await this.expenseSeries(sellerId, 30),
        pie: user.role === Role.EMPLOYEE
          ? await this.orderStatusPie(sellerId)
          : await this.categoryPie({ sellerId }),
        recentOrders: recentOrders.map((o) => this.shapeOrder(o)) };
    }

    if (user.role === Role.CUSTOMER) {
      const [myOrders, pendingOrders, wishlist, followed, myBaki, series7, series30,
        recentOrders] = await Promise.all([
        this.orders.count({ where: { customerId: user.id } }),
        this.orders.count({
          where: { customerId: user.id,
            status: { [Op.in]: ["pending_payment", "pending_verification", "confirmed", "packed"] } },
        }),
        this.wishlists.count({ where: { userId: user.id } }).catch(() => 0),
        this.follows.count({ where: { userId: user.id } }).catch(() => 0),
        this.customerBaki(user.id),
        this.orderSeries(user.id, 7), this.orderSeries(user.id, 30),
        this.orders.findAll({
          where: { customerId: user.id }, order: [["createdAt", "DESC"]], limit: 5,
        }),
      ]);
      return { ...base, stats: {
        myOrders, pendingOrders, wishlist, followed, totalBaki: myBaki,
      }, series7, series30, expenseSeries30: [],
        pie: await this.customerCategoryPie(user.id),
        recentOrders: recentOrders.map((o) => this.shapeOrder(o)) };
    }

    // Dynamic role: account + notification + message counts.
    return { ...base, stats: {
      notifications: unreadNotifications, messages: unreadMessages,
    }, series7: [], series30: [], expenseSeries30: [], pie: [], recentOrders: [] };
  }

  private async expenseSeries(sellerId: string, days: number) {
    const rows = await this.expenses.findAll({
      where: { sellerId }, attributes: ["amount", "expenseDate"],
    }).catch(() => []);
    const series: Array<{ date: string; amount: number }> = [];
    for (let i = days - 1; i >= 0; i--) {
      const day = this.startOfDay(i).toISOString().slice(0, 10);
      series.push({
        date: day,
        amount: rows.filter((r) => String(r.expenseDate).slice(0, 10) === day)
          .reduce((sum, r) => sum + Number(r.amount), 0),
      });
    }
    return series;
  }

  private async categoryPie(where: Record<string, unknown>) {
    const rows = await this.sales.findAll({
      where, attributes: ["productId", "totalPrice"],
    }).catch(() => []);
    if (!rows.length) return [];
    const products = await this.products.findAll({
      where: { id: { [Op.in]: [...new Set(rows.map((r) => r.productId))] } },
      attributes: ["id", "category"],
    }).catch(() => []);
    const catById = new Map(products.map((p) => [p.id, p.category]));
    const totals = new Map<string, number>();
    for (const row of rows) {
      const label = catById.get(row.productId) ?? "other";
      totals.set(label, (totals.get(label) ?? 0) + Number(row.totalPrice));
    }
    return [...totals.entries()]
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value).slice(0, 8);
  }

  private async orderStatusPie(sellerId: string) {
    const rows = await this.orders.findAll({
      where: { sellerId }, attributes: ["status"],
    }).catch(() => []);
    const totals = new Map<string, number>();
    for (const r of rows) totals.set(r.status, (totals.get(r.status) ?? 0) + 1);
    return [...totals.entries()].map(([label, value]) => ({ label, value }));
  }

  private async customerCategoryPie(customerId: string) {
    const rows = await this.orders.findAll({
      where: { customerId }, attributes: ["productId", "totalPrice"],
    }).catch(() => []);
    if (!rows.length) return [];
    const products = await this.products.findAll({
      where: { id: { [Op.in]: [...new Set(rows.map((r) => r.productId))] } },
      attributes: ["id", "category"],
    }).catch(() => []);
    const catById = new Map(products.map((p) => [p.id, p.category]));
    const totals = new Map<string, number>();
    for (const row of rows) {
      const label = catById.get(row.productId) ?? "other";
      totals.set(label, (totals.get(label) ?? 0) + Number(row.totalPrice));
    }
    return [...totals.entries()].map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value).slice(0, 8);
  }

  private shapeOrder(o: Order) {
    return {
      id: o.id, productName: o.productName, quantity: o.quantity,
      totalPrice: Number(o.totalPrice), status: o.status,
      createdAt: new Date(o.get("createdAt") as Date).toISOString(),
    };
  }

  private async ledgerBalance(
    model: typeof BakiEntry | typeof CreditorEntry, sellerId: string,
  ) {
    const rows = await (model as typeof BakiEntry).findAll({
      where: { sellerId }, order: [["createdAt", "DESC"]],
      attributes: ["bakiCustomerId", "creditorId", "balanceAfter"] as never,
    }).catch(() => []);
    const seen = new Set<string>();
    let total = 0;
    for (const row of rows as Array<Record<string, unknown>>) {
      const key = String(row.bakiCustomerId ?? row.creditorId ?? "");
      if (!key || seen.has(key)) continue;
      seen.add(key);
      total += Number(row.balanceAfter ?? 0);
    }
    return total;
  }

  private async customerBaki(userId: string) {
    const customers = await this.bakiCustomers.findAll({
      where: { customerUserId: userId }, attributes: ["id"],
    }).catch(() => []);
    if (!customers.length) return 0;
    const rows = await this.bakiEntries.findAll({
      where: { bakiCustomerId: { [Op.in]: customers.map((c) => c.id) } },
      order: [["createdAt", "DESC"]],
    }).catch(() => []);
    const seen = new Set<string>();
    let total = 0;
    for (const row of rows) {
      if (seen.has(row.bakiCustomerId)) continue;
      seen.add(row.bakiCustomerId);
      total += Number(row.balanceAfter ?? 0);
    }
    return total;
  }

  private async followerCount(ownerId: string) {
    const businesses = await this.businesses.findAll({
      where: { ownerId }, attributes: ["id"],
    }).catch(() => []);
    if (!businesses.length) return 0;
    return this.follows.count({
      where: { businessId: { [Op.in]: businesses.map((b) => b.id) } },
    }).catch(() => 0);
  }

  private async orderSeries(customerId: string, days: number) {
    const from = this.startOfDay(days - 1);
    const rows = await this.orders.findAll({
      where: { customerId, createdAt: { [Op.gte]: from } },
      attributes: ["totalPrice", "createdAt"],
    }).catch(() => []);
    const series: Array<{ date: string; amount: number }> = [];
    for (let i = days - 1; i >= 0; i--) {
      const day = this.startOfDay(i);
      const next = new Date(day); next.setDate(next.getDate() + 1);
      series.push({
        date: day.toISOString().slice(0, 10),
        amount: rows.filter((r) => {
          const at = new Date(r.get("createdAt") as Date);
          return at >= day && at < next;
        }).reduce((s, r) => s + Number(r.totalPrice), 0),
      });
    }
    return series;
  }
}

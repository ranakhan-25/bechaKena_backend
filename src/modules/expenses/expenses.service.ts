import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { Role } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { Expense } from "../../database/models/expense.model";
import { Product } from "../../database/models/product.model";
import { AccessService } from "../access/access.service";
import type { CreateExpenseDto } from "./dto/expenses.dto";

/** খরচ (user rule, 2026-12-16): summary, per-product/category totals. */
@Injectable()
export class ExpensesService {
  constructor(
    private readonly access: AccessService,
    @InjectModel(Expense) private readonly expenses: typeof Expense,
    @InjectModel(Product) private readonly products: typeof Product,
  ) {}

  private scope(user: AuthenticatedUser) {
    return user.role === Role.ADMIN ? {}
      : { sellerId: user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id };
  }

  private shape(e: Expense, productImage: string | null) {
    return {
      id: e.id, category: e.category, amount: Number(e.amount),
      expenseDate: e.expenseDate, description: e.description,
      productId: e.productId, productName: e.productName, productImage,
      paymentMethod: e.paymentMethod, receiptUrl: e.receiptUrl,
      createdByName: e.createdByName,
      createdAt: new Date(e.get("createdAt") as Date).toISOString(),
    };
  }

  async create(user: AuthenticatedUser, dto: CreateExpenseDto) {
    const sellerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const product = dto.productId ? await this.products.findByPk(dto.productId) : null;
    const expense = await this.expenses.create({
      sellerId, businessId: product?.businessId ?? null,
      category: dto.category, amount: dto.amount, expenseDate: dto.expenseDate,
      description: dto.description ?? null,
      productId: product?.id ?? null, productName: product?.name ?? null,
      paymentMethod: dto.paymentMethod, createdBy: user.id, createdByName: null,
    } as never);
    await this.access.audit(user, "expense.create", "expense", expense.id, null,
      { category: dto.category, amount: dto.amount });
    return this.shape(expense, product?.images?.[0] ?? null);
  }

  async list(user: AuthenticatedUser, q: {
    page?: number; perPage?: number; search?: string; category?: string; period?: string;
  } = {}) {
    const all = await this.expenses.findAll({
      where: this.scope(user), order: [["expenseDate", "DESC"], ["createdAt", "DESC"]],
    });
    const today = isoDay(new Date());
    const month = today.slice(0, 7);
    const year = today.slice(0, 4);
    const sum = (rows: Expense[]) => rows.reduce((s, e) => s + Number(e.amount), 0);
    const byCategory: Record<string, number> = {};
    const byProduct: Record<string, number> = {};
    for (const e of all) {
      byCategory[e.category] = (byCategory[e.category] ?? 0) + Number(e.amount);
      if (e.productName) byProduct[e.productName] = (byProduct[e.productName] ?? 0) + Number(e.amount);
    }
    let rows = all;
    if (q.period === "today") rows = rows.filter((e) => e.expenseDate === today);
    if (q.period === "month") rows = rows.filter((e) => e.expenseDate.startsWith(month));
    if (q.period === "year") rows = rows.filter((e) => e.expenseDate.startsWith(year));
    if (q.category) rows = rows.filter((e) => e.category === q.category);
    if (q.search) {
      const needle = q.search.toLowerCase();
      rows = rows.filter((e) =>
        (e.description ?? "").toLowerCase().includes(needle)
        || (e.productName ?? "").toLowerCase().includes(needle)
        || e.category.includes(needle));
    }
    const perPage = [5, 10, 20, 50].includes(Number(q.perPage)) ? Number(q.perPage) : 5;
    const page = Math.max(1, Number(q.page) || 1);
    const items = [];
    for (const e of rows.slice((page - 1) * perPage, page * perPage)) {
      const product = e.productId ? await this.products.findByPk(e.productId) : null;
      items.push(this.shape(e, product?.images?.[0] ?? null));
    }
    return {
      items, total: rows.length, page, perPage,
      summary: {
        today: sum(all.filter((e) => e.expenseDate === today)),
        month: sum(all.filter((e) => e.expenseDate.startsWith(month))),
        year: sum(all.filter((e) => e.expenseDate.startsWith(year))),
        byCategory, byProduct,
      },
    };
  }

  /** Single expense details page — same scope as list(). */
  async details(user: AuthenticatedUser, id: string) {
    const expense = await this.expenses.findOne({ where: { id, ...this.scope(user) } });
    if (!expense) throw new NotFoundException("খরচটি পাওয়া যায়নি");
    const product = expense.productId
      ? await this.products.findByPk(expense.productId) : null;
    return this.shape(expense, product?.images?.[0] ?? null);
  }

  async remove(user: AuthenticatedUser, id: string) {
    const expense = await this.expenses.findOne({ where: { id, ...this.scope(user) } });
    if (!expense) throw new NotFoundException("খরচটি পাওয়া যায়নি");
    await expense.destroy();
    await this.access.audit(user, "expense.delete", "expense", id, null, {});
    return { id, deleted: true };
  }
}

function isoDay(d: Date) { return d.toISOString().slice(0, 10); }

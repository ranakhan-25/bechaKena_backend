import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { Role } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { BakiCustomer } from "../../database/models/baki-customer.model";
import { BakiEntry } from "../../database/models/baki-entry.model";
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

  /** ক্রেতার নিজের হিসাব (phone-matched) + "ভুল আছে" flag. */
  async myAccount(user: AuthenticatedUser) {
    const customer = user.phone
      ? await this.customers.findOne({ where: { phone: user.phone } })
      : null;
    if (!customer) return { balance: 0, entries: [] };
    const entries = await this.entries.findAll({
      where: { bakiCustomerId: customer.id }, order: [["createdAt", "DESC"]],
    });
    return {
      balance: await this.balance(customer.id),
      entries: entries.map((e) => ({
        id: e.id, type: e.type, amount: Number(e.amount),
        balanceAfter: Number(e.balanceAfter), description: e.description,
        flagged: e.flagged, createdAt: new Date(e.createdAt).toISOString(),
      })),
    };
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

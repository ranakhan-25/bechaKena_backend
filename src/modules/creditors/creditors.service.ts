import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { Role } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { Creditor } from "../../database/models/creditor.model";
import { CreditorEntry } from "../../database/models/creditor-entry.model";
import { AccessService } from "../access/access.service";
import type { CreateCreditorDto, CreateCreditorEntryDto } from "./dto/creditors.dto";

/**
 * পাওনাদার (user rule, 2026-12-16): owner/admin only (employee
 * never), append-only ledger, settlement reminder 7/3/1 days
 * before via notification on list load, call button in UI,
 * NO in-site messaging to creditors.
 */
@Injectable()
export class CreditorsService {
  constructor(
    private readonly access: AccessService,
    @InjectModel(Creditor) private readonly creditors: typeof Creditor,
    @InjectModel(CreditorEntry) private readonly entries: typeof CreditorEntry,
  ) {}

  private assertAllowed(user: AuthenticatedUser) {
    if (user.role === Role.EMPLOYEE || user.role === Role.CUSTOMER)
      throw new ForbiddenException("পাওনাদার শুধু ব্যবসায়ী দেখতে পারবেন");
  }

  private scope(user: AuthenticatedUser) {
    return user.role === Role.ADMIN ? {} : { sellerId: user.id };
  }

  private async totals(creditorId: string) {
    const rows = await this.entries.findAll({
      where: { creditorId }, order: [["createdAt", "DESC"]],
    });
    const paid = rows.filter((e) => e.type === "payment")
      .reduce((s, e) => s + Number(e.amount), 0);
    const due = rows.filter((e) => e.type !== "payment")
      .reduce((s, e) => s + Number(e.amount), 0);
    return { totalDue: due, totalPaid: paid, balance: rows[0] ? Number(rows[0].balanceAfter) : 0, last: rows[0] ?? null };
  }

  async list(user: AuthenticatedUser, q: {
    page?: number; perPage?: number; search?: string; filter?: string;
  } = {}) {
    this.assertAllowed(user);
    const rows = await this.creditors.findAll({
      where: this.scope(user), order: [["createdAt", "DESC"]],
    });
    let items = [];
    for (const creditor of rows) {
      const totals = await this.totals(creditor.id);
      items.push({
        id: creditor.id, name: creditor.name, phone: creditor.phone,
        location: creditor.location, reason: creditor.reason,
        description: creditor.description, dueDate: creditor.dueDate,
        settlementDate: creditor.settlementDate, attachmentUrl: creditor.attachmentUrl,
        ...totals, last: undefined,
        lastTransactionAt: totals.last ? new Date(totals.last.createdAt).toISOString() : null,
        createdAt: new Date(creditor.get("createdAt") as Date).toISOString(),
      });
      await this.maybeRemind(user, creditor);
    }
    if (q.filter === "due") items = items.filter((i) => i.balance > 0);
    if (q.filter === "cleared") items = items.filter((i) => i.balance <= 0);
    if (q.search) {
      const needle = q.search.toLowerCase();
      items = items.filter((i) =>
        i.name.toLowerCase().includes(needle) || i.reason.toLowerCase().includes(needle)
        || (i.phone ?? "").includes(needle));
    }
    const perPage = [5, 10, 20, 50].includes(Number(q.perPage)) ? Number(q.perPage) : 5;
    const page = Math.max(1, Number(q.page) || 1);
    const soon = items.filter((i) => i.settlementDate && daysUntil(i.settlementDate) <= 7
      && daysUntil(i.settlementDate) >= 0 && i.balance > 0).length;
    return {
      items: items.slice((page - 1) * perPage, page * perPage),
      total: items.length, page, perPage,
      summary: {
        creditorCount: items.length,
        totalBalance: items.reduce((s, i) => s + Math.max(0, i.balance), 0),
        settlingSoon: soon,
      },
    };
  }

  private reminded = new Set<string>();
  private async maybeRemind(user: AuthenticatedUser, creditor: Creditor) {
    if (!creditor.settlementDate || user.role === Role.ADMIN) return;
    const days = daysUntil(creditor.settlementDate);
    if (![7, 3, 1].includes(days)) return;
    const key = `${creditor.id}:${days}:${new Date().toISOString().slice(0, 10)}`;
    if (this.reminded.has(key)) return;
    this.reminded.add(key);
    await this.access.notify(creditor.sellerId, "creditor_reminder",
      "পাওনাদার পরিশোধের তারিখ আসছে",
      `${creditor.name}-এর settlement তারিখ ${creditor.settlementDate} (${days} দিন বাকি)।`,
      "/dashboard/creditors", { creditorId: creditor.id });
  }

  async create(user: AuthenticatedUser, dto: CreateCreditorDto) {
    this.assertAllowed(user);
    const creditor = await this.creditors.create({
      sellerId: user.id, name: dto.name, phone: dto.phone ?? null,
      location: dto.location ?? null, reason: dto.reason,
      description: dto.description ?? null, dueDate: dto.dueDate ?? null,
      settlementDate: dto.settlementDate ?? null,
    } as never);
    await this.entries.create({
      creditorId: creditor.id, sellerId: user.id, type: "due",
      amount: dto.amount, balanceAfter: dto.amount,
      description: dto.reason, createdBy: user.id,
    } as never);
    await this.access.audit(user, "creditor.create", "creditor", creditor.id, null,
      { reason: dto.reason, amount: dto.amount });
    return { id: creditor.id, name: creditor.name };
  }

  async details(user: AuthenticatedUser, id: string) {
    this.assertAllowed(user);
    const creditor = await this.creditors.findOne({ where: { id, ...this.scope(user) } });
    if (!creditor) throw new NotFoundException("পাওনাদার পাওয়া যায়নি");
    const entries = await this.entries.findAll({
      where: { creditorId: id }, order: [["createdAt", "DESC"]],
    });
    const totals = await this.totals(id);
    return {
      id: creditor.id, name: creditor.name, phone: creditor.phone,
      location: creditor.location, reason: creditor.reason,
      description: creditor.description, dueDate: creditor.dueDate,
      settlementDate: creditor.settlementDate, attachmentUrl: creditor.attachmentUrl,
      createdAt: new Date(creditor.get("createdAt") as Date).toISOString(),
      totalDue: totals.totalDue, totalPaid: totals.totalPaid, balance: totals.balance,
      entries: entries.map((e) => ({
        id: e.id, type: e.type, amount: Number(e.amount),
        balanceAfter: Number(e.balanceAfter), description: e.description,
        createdAt: new Date(e.createdAt).toISOString(),
      })),
    };
  }

  async addEntry(user: AuthenticatedUser, id: string, dto: CreateCreditorEntryDto) {
    this.assertAllowed(user);
    const creditor = await this.creditors.findOne({ where: { id, ...this.scope(user) } });
    if (!creditor) throw new NotFoundException("পাওনাদার পাওয়া যায়নি");
    const totals = await this.totals(id);
    const delta = dto.type === "payment" ? -dto.amount : dto.amount;
    const entry = await this.entries.create({
      creditorId: id, sellerId: creditor.sellerId, type: dto.type,
      amount: dto.amount, balanceAfter: totals.balance + delta,
      description: dto.description ?? null, createdBy: user.id,
    } as never);
    await this.access.audit(user, `creditor.${dto.type}`, "creditor_entry", entry.id, null,
      { amount: dto.amount, balanceAfter: totals.balance + delta });
    return { id: entry.id, balanceAfter: totals.balance + delta };
  }
}

function daysUntil(dateOnly: string) {
  const target = new Date(`${dateOnly}T00:00:00`);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

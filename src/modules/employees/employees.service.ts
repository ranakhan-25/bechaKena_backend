import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { Role } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { EmployeeJoinRequest, JoinStatus } from "../../database/models/employee-join-request.model";
import { Notification } from "../../database/models/notification.model";
import { User, UserStatus } from "../../database/models/user.model";
import { Order } from "../../database/models/order.model";
import { Product } from "../../database/models/product.model";
import { Sale } from "../../database/models/sale.model";
import * as bcrypt from "bcryptjs";
import { TokenService } from "../auth/token.service";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../../config/env.schema";
import { assertImageSizes, uploadedFileUrl } from "../../common/utils/upload";

@Injectable()
export class EmployeesService {
  constructor(
    @InjectModel(EmployeeJoinRequest) private readonly joins: typeof EmployeeJoinRequest,
    @InjectModel(User) private readonly users: typeof User,
    @InjectModel(Notification) private readonly notifications: typeof Notification,
    private readonly tokens: TokenService,
    @InjectModel(Sale) private readonly sales: typeof Sale,
    @InjectModel(Order) private readonly orders: typeof Order,
    @InjectModel(Product) private readonly products: typeof Product,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private async shape(join: EmployeeJoinRequest) {
    const employee = await this.users.findByPk(join.employeeId);
    return {
      id: join.id, employeeId: join.employeeId,
      employeeName: employee?.name ?? "", employeePhone: employee?.phone ?? "",
      employeeEmail: employee?.email ?? "", employeeImageUrl: employee?.imageUrl ?? null,
      sellerId: join.sellerId,
      businessEmail: join.businessEmail ?? undefined,
      businessPhone: join.businessPhone ?? undefined,
      otpVerifiedAt: (join.otpVerifiedAt ?? join.get("createdAt") as Date).toISOString(),
      status: join.status,
      requestedAt: (join.requestedAt ?? join.otpVerifiedAt ?? join.get("createdAt") as Date).toISOString(),
      decidedAt: join.decidedAt?.toISOString() ?? null,
      decidedBy: join.decidedBy ?? null,
    };
  }

  async listJoinRequests(owner: AuthenticatedUser) {
    if (owner.role !== Role.SHOPKEEPER) throw new ForbiddenException("শুধু ব্যবসায়ী কর্মচারী অনুরোধ দেখতে পারবেন");
    const items = await this.joins.findAll({
      where: { sellerId: owner.id },
      order: [["createdAt", "DESC"]],
    });
    // Only OTP-verified requests reach the owner.
    const verified = items.filter((j) => j.otpVerifiedAt);
    return { items: await Promise.all(verified.map((j) => this.shape(j))) };
  }

  private async decide(owner: AuthenticatedUser, id: string, approve: boolean) {
    if (owner.role !== Role.SHOPKEEPER) throw new ForbiddenException("শুধু ব্যবসায়ী সিদ্ধান্ত নিতে পারবেন");
    const join = await this.joins.findOne({ where: { id, sellerId: owner.id } });
    if (!join || !join.otpVerifiedAt) throw new NotFoundException("কর্মচারী অনুরোধ পাওয়া যায়নি");
    const employee = await this.users.findByPk(join.employeeId);
    if (!employee) throw new NotFoundException("কর্মচারী অ্যাকাউন্ট পাওয়া যায়নি");
    await join.update({
      status: approve ? JoinStatus.APPROVED : JoinStatus.REJECTED,
      decidedAt: new Date(), decidedBy: owner.id,
    });
    await employee.update({
      status: approve ? UserStatus.ACTIVE : UserStatus.REJECTED,
      sellerId: owner.id, businessId: owner.shopId ?? employee.businessId,
    });
    if (!approve) await this.tokens.revokeAll(employee.id);
    await this.notifications.create({
      userId: employee.id, type: approve ? "employee_approved" : "employee_rejected",
      title: approve ? "কর্মচারী অনুরোধ অনুমোদিত হয়েছে" : "কর্মচারী অনুরোধ প্রত্যাখ্যান করা হয়েছে",
      body: approve ? "এখন আপনি লগইন করে কর্মচারী ড্যাশবোর্ড ব্যবহার করতে পারবেন।" : "মালিক আপনার অনুরোধ প্রত্যাখ্যান করেছেন।",
      href: "/login", metadata: { joinRequestId: join.id },
    } as never);
    return this.shape(join);
  }

  /** কর্মচারী list + summary (2026-12-16), default 5/page. */
  async listEmployees(owner: AuthenticatedUser, q: {
    page?: number; perPage?: number; search?: string; status?: string;
  } = {}) {
    if (owner.role !== Role.SHOPKEEPER && owner.role !== Role.ADMIN)
      throw new ForbiddenException("শুধু ব্যবসায়ী কর্মচারী দেখতে পারবেন");
    const where: Record<string, unknown> = owner.role === Role.ADMIN
      ? { role: Role.EMPLOYEE } : { role: Role.EMPLOYEE, sellerId: owner.id };
    if (q.status) where.status = q.status;
    const rows = await this.users.findAll({ where, order: [["createdAt", "DESC"]] });
    let items = rows.map((u) => ({
      id: u.id, name: u.name, phone: u.phone, email: u.email,
      imageUrl: u.imageUrl, designation: u.designation, status: u.status,
      joinedAt: u.joinedAt ?? new Date(u.get("createdAt") as Date).toISOString(),
      permissions: u.permissions ?? u.staffPermissions ?? [],
    }));
    if (q.search) {
      const needle = q.search.toLowerCase();
      items = items.filter((i) => i.name.toLowerCase().includes(needle)
        || i.phone.includes(needle) || (i.designation ?? "").toLowerCase().includes(needle));
    }
    const pending = owner.role === Role.ADMIN ? 0 : await this.joins.count({
      where: { sellerId: owner.id, status: JoinStatus.PENDING },
    });
    const perPage = [5, 10, 20, 50].includes(Number(q.perPage)) ? Number(q.perPage) : 5;
    const page = Math.max(1, Number(q.page) || 1);
    return {
      items: items.slice((page - 1) * perPage, page * perPage),
      total: items.length, page, perPage,
      summary: {
        total: items.length,
        active: items.filter((i) => i.status === UserStatus.ACTIVE).length,
        pendingRequests: pending,
      },
    };
  }

  async setDesignation(owner: AuthenticatedUser, id: string, designation: string) {
    const employee = await this.users.findOne({
      where: owner.role === Role.ADMIN
        ? { id, role: Role.EMPLOYEE } : { id, role: Role.EMPLOYEE, sellerId: owner.id },
    });
    if (!employee) throw new NotFoundException("কর্মচারী পাওয়া যায়নি");
    await employee.update({ designation });
    return { id, designation };
  }

  /** Performance: sales/orders/profit today/month/year. */
  async performance(owner: AuthenticatedUser, id: string) {
    const employee = await this.users.findOne({
      where: owner.role === Role.ADMIN
        ? { id, role: Role.EMPLOYEE } : { id, role: Role.EMPLOYEE, sellerId: owner.id },
    });
    if (!employee) throw new NotFoundException("কর্মচারী পাওয়া যায়নি");
    const sales = await this.sales.findAll({ where: { createdBy: id } });
    const periods = { today: startOfDay(), month: startOfMonth(), year: startOfYear() };
    const result: Record<string, { salesAmount: number; productsSold: number; profit: number | null }> = {};
    for (const [key, since] of Object.entries(periods)) {
      const inRange = sales.filter((s) => new Date(s.get("createdAt") as Date) >= since);
      let profit = 0; let hasCost = inRange.length > 0;
      for (const sale of inRange) {
        const product = await this.products.findByPk(sale.productId);
        if (!product?.costPrice) { hasCost = false; break; }
        profit += (Number(sale.unitPrice) - Number(product.costPrice)) * sale.quantity;
      }
      result[key] = {
        salesAmount: inRange.reduce((sum, s) => sum + Number(s.totalPrice), 0),
        productsSold: inRange.reduce((sum, s) => sum + s.quantity, 0),
        profit: hasCost ? profit : null,
      };
    }
    const delivered = await this.orders.count({
      where: { sellerId: owner.id, status: "delivered" },
    });
    return {
      id: employee.id, name: employee.name, designation: employee.designation,
      status: employee.status, phone: employee.phone, email: employee.email,
      joinedAt: employee.joinedAt ?? new Date(employee.get("createdAt") as Date).toISOString(),
      imageUrl: employee.imageUrl, salary: employee.salary ? Number(employee.salary) : null,
      permissions: employee.permissions ?? employee.staffPermissions ?? [],
      performance: result, shopDeliveredOrders: delivered,
    };
  }

  /**
   * Owner adds an employee directly (user rule, 2026-12-16):
   * only with employee.add permission (default OFF, admin
   * per-user tick) or admin. Employee is approved immediately
   * and logs in with phone/email + password as কর্মচারী.
   */
  async createEmployee(owner: AuthenticatedUser, dto: {
    name: string; phone: string; email: string; password: string;
    designation?: string; salary?: string; joinedAt?: string;
    permissions?: string | string[];
  }, image?: Express.Multer.File) {
    assertImageSizes([image ? [image] : undefined]);
    const permissions: string[] = Array.isArray(dto.permissions)
      ? dto.permissions
      : dto.permissions
        ? (JSON.parse(dto.permissions) as string[])
        : [];
    // Settings permissions can never go to an employee.
    const cleanPermissions = permissions.filter(
      (p) => !["settings.view", "settings.update"].includes(p));
    if (owner.role !== Role.ADMIN && !(owner.permissions ?? []).includes("employee.add"))
      throw new ForbiddenException(
        "কর্মচারী যোগ করার access নেই — admin tick দিলে পারবেন / No employee-add access");
    const existing = await this.users.findOne({
      where: { email: dto.email, role: Role.EMPLOYEE },
    });
    if (existing) throw new BadRequestException("এই ইমেইলে কর্মচারী আগেই আছে");
    const employee = await this.users.create({
      name: dto.name, phone: dto.phone, email: dto.email,
      passwordHash: await bcrypt.hash(dto.password, 10),
      role: Role.EMPLOYEE, status: UserStatus.ACTIVE,
      sellerId: owner.id, businessId: owner.shopId ?? null,
      designation: dto.designation ?? null,
      salary: dto.salary ? Number(dto.salary) : null,
      joinedAt: dto.joinedAt || null,
      imageUrl: uploadedFileUrl(this.config, image),
      permissions: cleanPermissions, staffPermissions: cleanPermissions,
    } as never);
    return { id: employee.id, name: employee.name, status: employee.status };
  }

  async setEmployeeStatus(owner: AuthenticatedUser, id: string, active: boolean) {
    const employee = await this.users.findOne({
      where: owner.role === Role.ADMIN
        ? { id, role: Role.EMPLOYEE } : { id, role: Role.EMPLOYEE, sellerId: owner.id },
    });
    if (!employee) throw new NotFoundException("কর্মচারী পাওয়া যায়নি");
    await employee.update({ status: active ? UserStatus.ACTIVE : UserStatus.BANNED });
    if (!active) await this.tokens.revokeAll(employee.id);
    return { id, status: employee.status };
  }

  approve(owner: AuthenticatedUser, id: string) { return this.decide(owner, id, true); }
  reject(owner: AuthenticatedUser, id: string) { return this.decide(owner, id, false); }
}

function startOfDay() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function startOfMonth() { const d = startOfDay(); d.setDate(1); return d; }
function startOfYear() { const d = startOfMonth(); d.setMonth(0); return d; }

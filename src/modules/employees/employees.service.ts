import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { Role } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { EmployeeJoinRequest, JoinStatus } from "../../database/models/employee-join-request.model";
import { Notification } from "../../database/models/notification.model";
import { User, UserStatus } from "../../database/models/user.model";
import { TokenService } from "../auth/token.service";

@Injectable()
export class EmployeesService {
  constructor(
    @InjectModel(EmployeeJoinRequest) private readonly joins: typeof EmployeeJoinRequest,
    @InjectModel(User) private readonly users: typeof User,
    @InjectModel(Notification) private readonly notifications: typeof Notification,
    private readonly tokens: TokenService,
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

  approve(owner: AuthenticatedUser, id: string) { return this.decide(owner, id, true); }
  reject(owner: AuthenticatedUser, id: string) { return this.decide(owner, id, false); }
}

import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { isDeleted, shapeSubscriptionPlan } from "../../common/utils/shape";
import { SubscriptionPlan } from "../../database/models/subscription-plan.model";
import { AccessService } from "../access/access.service";
import type {
  AdminSubscriptionPlanDto, AdminSubscriptionPlanStatusDto,
  AdminUpdateSubscriptionPlanDto,
} from "./dto/admin.dto";

/**
 * Subscription plans (user rule, 2026-12-14): admin creates /
 * updates / soft-deletes / restores plans (bn+en) and ticks where
 * each shows — packages page and/or landing. Public lists read
 * active plans only; no dummy plans are seeded. Every admin
 * mutation is audit-logged.
 */
@Injectable()
export class AdminSubscriptionPlansService {
  constructor(
    private readonly access: AccessService,
    @InjectModel(SubscriptionPlan) private readonly plans: typeof SubscriptionPlan,
  ) {}

  /** Admin list: every plan incl. soft-deleted (deletedAt set). */
  async list() {
    const rows = await this.plans.findAll({
      order: [["order", "ASC"], ["createdAt", "ASC"]], paranoid: false,
    });
    return { items: rows.map((p) => shapeSubscriptionPlan(p)) };
  }

  async create(admin: AuthenticatedUser, dto: AdminSubscriptionPlanDto) {
    const row = await this.plans.create({
      nameBn: dto.nameBn, nameEn: dto.nameEn,
      descriptionBn: dto.descriptionBn ?? null,
      descriptionEn: dto.descriptionEn ?? null,
      priceBdt: dto.priceBdt,
      durationValue: dto.durationValue, durationUnit: dto.durationUnit,
      featuresBn: dto.featuresBn ?? [], featuresEn: dto.featuresEn ?? [],
      isActive: dto.isActive ?? true,
      isHighlighted: dto.isHighlighted ?? false,
      showOnPackagesPage: dto.showOnPackagesPage ?? true,
      showOnLanding: dto.showOnLanding ?? false,
      order: dto.order ?? 0, creatorId: admin.id,
    } as never);
    await this.access.audit(admin, "subscription.create", "subscription_plan", row.id,
      null, { nameBn: row.nameBn, priceBdt: Number(row.priceBdt) });
    return shapeSubscriptionPlan(row);
  }

  private async findRow(id: string) {
    const row = await this.plans.findByPk(id, { paranoid: false });
    if (!row) throw new NotFoundException("সাবস্ক্রিপশন প্ল্যান পাওয়া যায়নি");
    return row;
  }

  async update(
    admin: AuthenticatedUser, id: string, dto: AdminUpdateSubscriptionPlanDto,
  ) {
    const row = await this.findRow(id);
    const before = { nameBn: row.nameBn, priceBdt: Number(row.priceBdt), isActive: row.isActive };
    if (isDeleted(row)) await row.restore();
    const patch: Record<string, unknown> = {};
    for (const field of [
      "nameBn", "nameEn", "descriptionBn", "descriptionEn", "priceBdt",
      "durationValue", "durationUnit", "featuresBn", "featuresEn",
      "isActive", "isHighlighted", "showOnPackagesPage", "showOnLanding", "order",
    ] as const) {
      if (dto[field] !== undefined) patch[field] = dto[field];
    }
    await row.update(patch as never);
    await this.access.audit(admin, "subscription.update", "subscription_plan", id,
      before, { nameBn: row.nameBn, priceBdt: Number(row.priceBdt), isActive: row.isActive });
    return shapeSubscriptionPlan(row);
  }

  async setStatus(
    admin: AuthenticatedUser, id: string, dto: AdminSubscriptionPlanStatusDto,
  ) {
    const row = await this.findRow(id);
    const before = { isActive: row.isActive };
    if (isDeleted(row)) await row.restore();
    await row.update({ isActive: dto.isActive } as never);
    await this.access.audit(admin, "subscription.status", "subscription_plan", id,
      before, { isActive: row.isActive });
    return shapeSubscriptionPlan(row);
  }

  async delete(admin: AuthenticatedUser, id: string) {
    const row = await this.findRow(id);
    const before = { nameBn: row.nameBn, isActive: row.isActive };
    if (!isDeleted(row)) await row.destroy();
    await this.access.audit(admin, "subscription.delete", "subscription_plan", id,
      before, { deleted: true });
    return shapeSubscriptionPlan(row);
  }

  async restore(admin: AuthenticatedUser, id: string) {
    const row = await this.findRow(id);
    if (isDeleted(row)) await row.restore();
    await this.access.audit(admin, "subscription.restore", "subscription_plan", id,
      null, { nameBn: row.nameBn });
    return shapeSubscriptionPlan(row);
  }
}

import {
  BadRequestException, Injectable, NotFoundException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { Role } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { coverOf, imagesOf } from "../../common/utils/shape";
import { Business } from "../../database/models/business.model";
import { BusinessFollow } from "../../database/models/business-follow.model";

/**
 * Follow/star a business (user rule, 2026-12-16): toggle follow,
 * follower count, my followed businesses; new product notifies
 * followers (in catalog insert). Own business cannot be followed.
 */
@Injectable()
export class FollowsService {
  constructor(
    @InjectModel(BusinessFollow) private readonly follows: typeof BusinessFollow,
    @InjectModel(Business) private readonly businesses: typeof Business,
  ) {}

  async toggle(user: AuthenticatedUser, businessId: string) {
    const business = await this.businesses.findOne({
      where: { id: businessId, status: "approved" },
    });
    if (!business) throw new NotFoundException("ব্যবসা পাওয়া যায়নি");
    if (business.ownerId === user.id)
      throw new BadRequestException("নিজের ব্যবসা নিজে ফলো করা যাবে না");
    const existing = await this.follows.findOne({
      where: { userId: user.id, businessId },
    });
    if (existing) await existing.destroy();
    else await this.follows.create({ userId: user.id, businessId } as never);
    return {
      businessId,
      following: !existing,
      followerCount: await this.follows.count({ where: { businessId } }),
    };
  }

  async status(user: AuthenticatedUser | undefined, businessId: string) {
    return {
      businessId,
      following: user
        ? Boolean(await this.follows.findOne({ where: { userId: user.id, businessId } }))
        : false,
      followerCount: await this.follows.count({ where: { businessId } }),
    };
  }

  async mine(user: AuthenticatedUser, q: { page?: number; perPage?: number; search?: string } = {}) {
    const perPage = [5, 10, 20, 50].includes(Number(q.perPage)) ? Number(q.perPage) : 5;
    const page = Math.max(1, Number(q.page) || 1);
    const rows = await this.follows.findAll({
      where: { userId: user.id }, order: [["createdAt", "DESC"]],
    });
    const businesses = rows.length
      ? await this.businesses.findAll({
          where: { id: rows.map((r) => r.businessId), status: "approved" },
        })
      : [];
    const byId = new Map(businesses.map((b) => [b.id, b]));
    let items = [];
    for (const row of rows) {
      const b = byId.get(row.businessId);
      if (!b) continue;
      items.push({
        id: b.id, name: b.name, location: b.location, category: b.category,
        imageUrl: coverOf(b), images: imagesOf(b), videoUrl: b.videoUrl ?? null,
        phone: b.phone ?? null, email: b.contactEmail ?? null,
        followerCount: await this.follows.count({ where: { businessId: b.id } }),
        following: true,
        followedAt: new Date(row.createdAt).toISOString(),
      });
    }
    const needle = (q.search ?? "").trim().toLowerCase();
    if (needle)
      items = items.filter((i) =>
        [i.name, i.location].some((v) => (v ?? "").toLowerCase().includes(needle)));
    const total = items.length;
    return { items: items.slice((page - 1) * perPage, page * perPage), total, page, perPage };
  }

  /** ব্যবসায়ী dashboard: follower count per own business. */
  async myBusinessFollowers(user: AuthenticatedUser) {
    const ownerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const businesses = await this.businesses.findAll({
      where: user.role === Role.ADMIN ? {} : { ownerId },
    });
    const items = [];
    for (const b of businesses)
      items.push({
        businessId: b.id, name: b.name,
        followerCount: await this.follows.count({ where: { businessId: b.id } }),
      });
    return { items, totalFollowers: items.reduce((s, i) => s + i.followerCount, 0) };
  }
}

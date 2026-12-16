import {
  BadRequestException, Injectable, NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectModel } from "@nestjs/sequelize";
import { Op } from "sequelize";
import { Role } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { normalisePhone } from "../../common/utils/phone";
import {
  isDeleted, shapeManagedBusiness, shapeManagedMarket, shapeManagedProduct,
} from "../../common/utils/shape";
import { assertImages, collectImageFiles, MAX_IMAGES, uploadedFileUrl, uploadedFileUrls } from "../../common/utils/upload";
import type { Env } from "../../config/env.schema";
import { Business } from "../../database/models/business.model";
import { Market } from "../../database/models/market.model";
import { Product } from "../../database/models/product.model";
import { User } from "../../database/models/user.model";
import { AccessService } from "../access/access.service";
import {
  CatalogService, type BusinessFiles, type MarketFiles, type ProductFiles,
} from "../catalog/catalog.service";
import type {
  AssignBusinessesDto, CreateBusinessDto, CreateMarketDto, CreateProductDto,
  ManagedStatusDto, UpdateManagedDto,
} from "../catalog/dto/catalog.dto";

export type ManagedKind = "products" | "businesses" | "markets";

/**
 * Admin full control over products / businesses / markets
 * (user rule, 2026-12-14): all statuses incl. deleted, create,
 * update, set pending/suspended/approved/active, soft-delete,
 * restore, market details with its businesses + creator, assign
 * businesses to a market. Every mutation is audit-logged.
 */
@Injectable()
export class AdminManagedService {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly access: AccessService,
    private readonly catalog: CatalogService,
    @InjectModel(Product) private readonly products: typeof Product,
    @InjectModel(Business) private readonly businesses: typeof Business,
    @InjectModel(Market) private readonly markets: typeof Market,
    @InjectModel(User) private readonly users: typeof User,
  ) {}

  // ---------- lists ----------
  async list(kind: ManagedKind) {
    if (kind === "products") {
      const rows = await this.products.findAll({ order: [["createdAt", "DESC"]], paranoid: false });
      const [bizById, userById] = await Promise.all([
        this.catalog.businessMap(rows.map((r) => r.businessId)),
        this.catalog.userMap([...rows.map((r) => r.ownerId), ...rows.map((r) => r.creatorId)]),
      ]);
      return {
        items: rows.map((p) => shapeManagedProduct(p, {
          businessName: p.businessId ? bizById.get(p.businessId)?.name ?? null : null,
          ownerName: p.ownerId ? userById.get(p.ownerId)?.name ?? null : null,
          ownerEmail: p.ownerId ? userById.get(p.ownerId)?.email ?? null : null,
          ownerPhone: p.ownerId ? userById.get(p.ownerId)?.phone ?? null : null,
          creatorName: p.creatorId ? userById.get(p.creatorId)?.name ?? null : null,
        })),
      };
    }
    if (kind === "businesses") {
      const rows = await this.businesses.findAll({ order: [["createdAt", "DESC"]], paranoid: false });
      const userById = await this.catalog.userMap(
        [...rows.map((r) => r.ownerId), ...rows.map((r) => r.creatorId)],
      );
      return {
        items: rows.map((b) => shapeManagedBusiness(b, {
          ownerEmail: b.ownerId ? userById.get(b.ownerId)?.email ?? null : null,
          creatorName: b.creatorId ? userById.get(b.creatorId)?.name ?? null : null,
        })),
      };
    }
    // Markets: pending/rejected ব্যবসায়ী requests live in the
    // requests list; the managed list holds live/admin markets.
    const rows = await this.markets.findAll({
      where: { [Op.not]: { source: "request", status: { [Op.in]: ["pending", "rejected"] } } },
      order: [["createdAt", "DESC"]], paranoid: false,
    });
    const [userById, bizById, counts] = await Promise.all([
      this.catalog.userMap(rows.map((r) => r.creatorId)),
      this.catalog.businessMap(rows.map((r) => r.businessId)),
      this.catalog.businessCountsByMarket(rows.map((r) => r.id)),
    ]);
    return {
      items: rows.map((m) => shapeManagedMarket(m, {
        creatorName: m.creatorId ? userById.get(m.creatorId)?.name ?? null : null,
        ownerName: m.creatorId ? userById.get(m.creatorId)?.name ?? null : null,
        ownerEmail: m.creatorId ? userById.get(m.creatorId)?.email ?? null : null,
        ownerPhone: m.creatorId ? userById.get(m.creatorId)?.phone ?? null : null,
        businessName: m.businessId ? bizById.get(m.businessId)?.name ?? null : null,
        businessCount: counts.get(m.id) ?? 0,
      })),
    };
  }

  // ---------- creates ----------
  async createProduct(admin: AuthenticatedUser, dto: CreateProductDto, files: ProductFiles) {
    const images = files.images ?? [];
    assertImages(images, `পণ্যের ১ থেকে ${MAX_IMAGES}টি ছবি দিন / Add 1–${MAX_IMAGES} product photos`);
    let business: Business | null = null;
    if (dto.businessId) {
      business = await this.businesses.findByPk(dto.businessId);
      if (!business) throw new NotFoundException("ব্যবসা পাওয়া যায়নি");
    } else if (dto.ownerId) {
      business = await this.businesses.findOne({ where: { ownerId: dto.ownerId } });
    }
    const ownerId = dto.ownerId ?? business?.ownerId ?? null;
    if (dto.ownerId) {
      const owner = await this.users.findByPk(dto.ownerId);
      if (!owner) throw new NotFoundException("মালিক ব্যবহারকারী পাওয়া যায়নি");
    }
    const created = await this.catalog.insertProduct({
      dto, images, video: files.video?.[0],
      businessId: business?.id ?? null, ownerId,
      creatorId: admin.id, creatorRole: Role.ADMIN, actor: admin,
    });
    const row = await this.products.findByPk(created.id);
    return shapeManagedProduct(row!);
  }

  async createBusiness(admin: AuthenticatedUser, dto: CreateBusinessDto, files: BusinessFiles) {
    let owner: User | null = null;
    if (dto.ownerId) {
      owner = await this.users.findByPk(dto.ownerId);
      if (!owner) throw new NotFoundException("মালিক ব্যবহারকারী পাওয়া যায়নি");
      if (owner.role !== Role.SHOPKEEPER)
        throw new BadRequestException("ব্যবসার মালিক ব্যবসায়ী অ্যাকাউন্ট হতে হবে");
    }
    const business = await this.catalog.insertBusiness({
      dto, files, ownerId: owner?.id ?? null,
      creatorId: admin.id, creatorRole: Role.ADMIN, actor: admin,
    });
    if (owner && !owner.businessId) await owner.update({ businessId: business.id, sellerId: owner.id });
    return shapeManagedBusiness(business, {
      ownerEmail: owner?.email ?? null, creatorName: admin.email ?? null,
    });
  }

  async createMarket(admin: AuthenticatedUser, dto: CreateMarketDto, files: MarketFiles) {
    const marketImages = collectImageFiles(files, "images", "image");
    assertImages(marketImages, "মার্কেটের অন্তত একটি ছবি দিন / Add at least one market photo");
    const marketImageUrls = uploadedFileUrls(this.config, marketImages);
    const phone = dto.contactPhone ? normalisePhone(dto.contactPhone) : null;
    if (dto.contactPhone && !phone)
      throw new BadRequestException("সঠিক যোগাযোগের ফোন নম্বর দিন (01XXXXXXXXX)");
    const market = await this.markets.create({
      name: dto.name.trim(), location: dto.location.trim(),
      description: dto.description?.trim() ?? "", contactPhone: phone,
      imageUrl: marketImageUrls[0], images: marketImageUrls,
      videoUrl: uploadedFileUrl(this.config, files.video?.[0]) ?? dto.videoUrl?.trim() ?? null,
      status: "approved", source: "admin",
      creatorId: admin.id, creatorRole: Role.ADMIN,
      requestedAt: new Date(), decidedBy: admin.id, decidedAt: new Date(),
    } as never);
    await this.access.audit(admin, "market.create", "market", market.id, null, { name: market.name });
    const creator = await this.users.findByPk(admin.id);
    return shapeManagedMarket(market, { creatorName: creator?.name ?? null, businessCount: 0 });
  }

  // ---------- details ----------
  async getBusiness(id: string) {
    const b = await this.businesses.findByPk(id, { paranoid: false });
    if (!b) throw new NotFoundException("ব্যবসা পাওয়া যায়নি");
    const [owner, creator] = await Promise.all([
      b.ownerId ? this.users.findByPk(b.ownerId, { paranoid: false }) : null,
      b.creatorId ? this.users.findByPk(b.creatorId, { paranoid: false }) : null,
    ]);
    return shapeManagedBusiness(b, {
      ownerEmail: owner?.email ?? null, creatorName: creator?.name ?? null,
    });
  }

  async getMarket(id: string) {
    const m = await this.markets.findByPk(id, { paranoid: false });
    if (!m) throw new NotFoundException("মার্কেট পাওয়া যায়নি");
    const [creator, businesses] = await Promise.all([
      m.creatorId ? this.users.findByPk(m.creatorId, { paranoid: false }) : null,
      this.businesses.findAll({ where: { marketId: m.id }, order: [["createdAt", "DESC"]] }),
    ]);
    return {
      ...shapeManagedMarket(m, {
        creatorName: creator?.name ?? null,
        ownerName: creator?.name ?? null,
        ownerEmail: creator?.email ?? null,
        ownerPhone: creator?.phone ?? null,
        businessCount: businesses.length,
      }),
      businesses: businesses.map((b) => ({ id: b.id, name: b.name, location: b.location })),
    };
  }

  async assignMarketBusinesses(admin: AuthenticatedUser, id: string, dto: AssignBusinessesDto) {
    const market = await this.markets.findByPk(id);
    if (!market) throw new NotFoundException("মার্কেট পাওয়া যায়নি");
    const ids = [...new Set(dto.businessIds)];
    if (ids.length) {
      const found = await this.businesses.findAll({ where: { id: { [Op.in]: ids } } });
      if (found.length !== ids.length)
        throw new BadRequestException("কিছু ব্যবসা পাওয়া যায়নি");
    }
    const before = await this.businesses.findAll({ where: { marketId: id }, attributes: ["id"] });
    await this.businesses.update({ marketId: null }, { where: { marketId: id } });
    if (ids.length)
      await this.businesses.update({ marketId: id }, { where: { id: { [Op.in]: ids } } });
    await this.access.audit(admin, "market.businesses", "market", id,
      { businessIds: before.map((b) => b.id) }, { businessIds: ids });
    return this.getMarket(id);
  }

  // ---------- update / status / delete / restore ----------
  private async findRow(kind: ManagedKind, id: string) {
    const model = (kind === "products" ? this.products
      : kind === "businesses" ? this.businesses : this.markets) as typeof Product;
    const row = await model.findByPk(id, { paranoid: false });
    if (!row) throw new NotFoundException("আইটেম পাওয়া যায়নি");
    return row as Product & Business & Market;
  }

  private shapeRow(kind: ManagedKind, row: Product & Business & Market) {
    if (kind === "products") return shapeManagedProduct(row);
    if (kind === "businesses") return shapeManagedBusiness(row);
    return shapeManagedMarket(row);
  }

  private normaliseStatus(kind: ManagedKind, status: string): string {
    if (kind === "products") {
      if (status === "approved") return "active";
      if (["active", "pending", "suspended"].includes(status)) return status;
    } else {
      if (status === "active") return "approved";
      if (["approved", "pending", "suspended", "rejected"].includes(status)) return status;
    }
    throw new BadRequestException(`এই অবস্থা দেওয়া যাবে না: ${status}`);
  }

  async update(admin: AuthenticatedUser, kind: ManagedKind, id: string, dto: UpdateManagedDto) {
    const row = await this.findRow(kind, id);
    const before = { name: row.name, status: isDeleted(row) ? "deleted" : row.status };
    if (dto.status === "deleted") {
      await row.destroy();
      await this.access.audit(admin, `${kind}.delete`, kind, id, before, { status: "deleted" });
      return this.shapeRow(kind, row);
    }
    if (isDeleted(row)) await row.restore();
    const patch: Record<string, unknown> = {};
    if (dto.name) patch.name = dto.name.trim();
    if (kind !== "products" && dto.location) patch.location = dto.location.trim();
    if (kind === "products") {
      if (dto.retailPrice !== undefined) patch.retailPrice = dto.retailPrice;
      if (dto.wholesalePrice !== undefined) patch.wholesalePrice = dto.wholesalePrice;
      if (dto.stockQuantity !== undefined) patch.stockQuantity = dto.stockQuantity;
      if (dto.category) patch.category = dto.category;
      if (dto.description !== undefined) patch.description = dto.description;
    }
    if (kind === "markets") {
      if (dto.description !== undefined) patch.description = dto.description;
      if (dto.contactPhone !== undefined)
        patch.contactPhone = dto.contactPhone ? normalisePhone(dto.contactPhone) : null;
    }
    if (dto.status) {
      patch.status = this.normaliseStatus(kind, dto.status);
      patch.decidedBy = admin.id;
      patch.decidedAt = new Date();
    }
    const oldRetail = kind === "products" ? Number((row as Product).retailPrice) : null;
    const oldWholesale = kind === "products" ? Number((row as Product).wholesalePrice) : null;
    await row.update(patch as never);
    if (kind === "products" && oldRetail != null
      && (Number((row as Product).retailPrice) !== oldRetail
        || Number((row as Product).wholesalePrice) !== oldWholesale))
      await this.catalog.recordPriceChange(row as Product, oldRetail, oldWholesale, admin);
    await this.access.audit(admin, `${kind}.update`, kind, id, before,
      { name: row.name, status: row.status });
    // Owner notified on business approve/reject (2026-12-14),
    // personal notification to the ব্যবসায়ী account only.
    const nextStatus: string = row.status;
    if (kind === "businesses" && dto.status && before.status !== nextStatus
      && (nextStatus === "approved" || nextStatus === "rejected")) {
      const ownerId = (row as unknown as Business).ownerId;
      if (ownerId)
        await this.access.notify(
          ownerId,
          nextStatus === "approved" ? "business_approved" : "business_rejected",
          nextStatus === "approved" ? "আপনার ব্যবসা অনুমোদিত হয়েছে" : "আপনার ব্যবসার অনুমোদন প্রত্যাখ্যান করা হয়েছে",
          nextStatus === "approved"
            ? `“${row.name}” এখন চালু আছে, পণ্য যোগ করতে পারবেন।`
            : `“${row.name}” অনুমোদন পায়নি। তথ্য ঠিক করে আবার অনুমোদনের জন্য পাঠাতে পারবেন।`,
          "/dashboard", { businessId: row.id },
        );
    }
    if (kind === "products" && dto.status && before.status !== nextStatus
      && nextStatus === "active") {
      const product = row as unknown as Product;
      if (product.ownerId)
        await this.access.notify(product.ownerId, "product_published",
          "আপনার পণ্য প্রকাশিত হয়েছে",
          `“${row.name}” এখন সবার কাছে দেখা যাচ্ছে।`,
          `/products/${row.id}`, { productId: row.id });
      if (product.businessId) {
        const followers = await this.catalog.notifyFollowersNewProduct(product).catch(() => 0);
        void followers;
      }
    }
    return this.shapeRow(kind, row);
  }

  async setStatus(admin: AuthenticatedUser, kind: ManagedKind, id: string, dto: ManagedStatusDto) {
    return this.update(admin, kind, id, { status: dto.status as UpdateManagedDto["status"] });
  }

  async approveBusiness(admin: AuthenticatedUser, id: string) {
    return this.update(admin, "businesses", id, { status: "approved" });
  }

  async delete(admin: AuthenticatedUser, kind: ManagedKind, id: string) {
    const row = await this.findRow(kind, id);
    const before = { name: row.name, status: isDeleted(row) ? "deleted" : row.status };
    await row.destroy();
    await this.access.audit(admin, `${kind}.delete`, kind, id, before, { status: "deleted" });
    return this.shapeRow(kind, row);
  }

  async restore(admin: AuthenticatedUser, kind: ManagedKind, id: string) {
    const row = await this.findRow(kind, id);
    const before = { name: row.name, status: isDeleted(row) ? "deleted" : row.status };
    if (isDeleted(row)) await row.restore();
    await row.update({
      status: kind === "products" ? "active" : "approved",
      decidedBy: admin.id, decidedAt: new Date(),
    } as never);
    await this.access.audit(admin, `${kind}.restore`, kind, id, before, { status: row.status });
    return this.shapeRow(kind, row);
  }
}

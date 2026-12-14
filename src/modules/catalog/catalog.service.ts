import {
  BadRequestException, ForbiddenException, Injectable, NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectModel } from "@nestjs/sequelize";
import { Op } from "sequelize";
import { Role } from "../../common/constants/roles";
import { paginated } from "../../common/dto/pagination-query.dto";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { normalisePhone } from "../../common/utils/phone";
import {
  shapeCategory, shapeManagedBusiness, shapeManagedMarket,
  shapeManagedProduct, shapeMarketRequest,
} from "../../common/utils/shape";
import { assertImageSizes, uploadedFileUrl } from "../../common/utils/upload";
import type { Env } from "../../config/env.schema";
import { Business } from "../../database/models/business.model";
import { Category } from "../../database/models/category.model";
import { ContactMessage } from "../../database/models/contact-message.model";
import { Market } from "../../database/models/market.model";
import { Product } from "../../database/models/product.model";
import { ProductVariant } from "../../database/models/product-variant.model";
import { User } from "../../database/models/user.model";
import { AccessService } from "../access/access.service";
import type {
  ContactDto, CreateBusinessDto, CreateMarketDto, CreateProductDto, PublicListQueryDto,
} from "./dto/catalog.dto";

export interface ProductFiles { images?: Express.Multer.File[] }
export interface BusinessFiles { businessImage?: Express.Multer.File[]; businessVideo?: Express.Multer.File[] }
export interface MarketFiles { image?: Express.Multer.File[] }

/**
 * Public catalog + ব্যবসায়ী create flows (user rules, 2026-12-14).
 * Public reads return ONLY approved/active items and public
 * fields; creates resolve the owner/business from the session —
 * the client never sends an owner id it could forge (admin create
 * is the one exception, in the admin module).
 */
@Injectable()
export class CatalogService {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly access: AccessService,
    @InjectModel(Product) private readonly products: typeof Product,
    @InjectModel(ProductVariant) private readonly variants: typeof ProductVariant,
    @InjectModel(Business) private readonly businesses: typeof Business,
    @InjectModel(Market) private readonly markets: typeof Market,
    @InjectModel(Category) private readonly categories: typeof Category,
    @InjectModel(ContactMessage) private readonly contactMessages: typeof ContactMessage,
    @InjectModel(User) private readonly users: typeof User,
  ) {}

  // ---------- public reads ----------
  async publicStats() {
    await this.access.ensureSeeded();
    const [totalBusinesses, totalMarkets, totalCategories, totalProducts] = await Promise.all([
      this.businesses.count({ where: { status: "approved" } }),
      this.markets.count({ where: { status: "approved" } }),
      this.categories.count({ where: { isActive: true } }),
      this.products.count({ where: { status: "active" } }),
    ]);
    return { totalBusinesses, totalMarkets, totalCategories, totalProducts };
  }

  async listPublicProducts(q: PublicListQueryDto) {
    const where: Record<string, unknown> = { status: "active" };
    if (q.category) where.category = q.category;
    if (q.search) where.name = { [Op.iLike]: `%${q.search}%` };
    let businessIds: string[] | null = null;
    if (q.location) {
      const rows = await this.businesses.findAll({
        where: { status: "approved", location: { [Op.iLike]: `%${q.location}%` } },
        attributes: ["id"],
      });
      const marketRows = await this.markets.findAll({
        where: { status: "approved", location: { [Op.iLike]: `%${q.location}%` } },
        attributes: ["id"],
      });
      const inMarkets = marketRows.length
        ? await this.businesses.findAll({
            where: { status: "approved", marketId: { [Op.in]: marketRows.map((m) => m.id) } },
            attributes: ["id"],
          })
        : [];
      businessIds = [...rows.map((r) => r.id), ...inMarkets.map((r) => r.id)];
      where.businessId = { [Op.in]: businessIds.length ? businessIds : ["00000000-0000-0000-0000-000000000000"] };
    }
    const { rows, count } = await this.products.findAndCountAll({
      where, order: [["createdAt", "DESC"]], limit: q.limit, offset: q.skip,
    });
    const bizById = await this.businessMap(rows.map((r) => r.businessId));
    const catByKey = await this.categoryMap(rows.map((r) => r.category));
    return paginated(rows.map((p) => ({
      id: p.id, name: p.name, price: Number(p.retailPrice),
      imageUrl: p.images?.[0] ?? undefined,
      businessName: p.businessId ? bizById.get(p.businessId)?.name : undefined,
      categoryName: catByKey.get(p.category)?.nameBn ?? p.category,
      category: p.category, description: p.description,
      stockQuantity: p.stockQuantity,
    })), count, q);
  }

  async publicProduct(id: string) {
    const p = await this.products.findOne({ where: { id, status: "active" } });
    if (!p) throw new NotFoundException("পণ্য পাওয়া যায়নি");
    const [biz, variants] = await Promise.all([
      p.businessId ? this.businesses.findByPk(p.businessId) : null,
      this.variants.findAll({ where: { productId: p.id } }),
    ]);
    return {
      id: p.id, name: p.name, price: Number(p.retailPrice),
      retailPrice: Number(p.retailPrice), wholesalePrice: Number(p.wholesalePrice),
      category: p.category, description: p.description,
      stockQuantity: p.stockQuantity, images: p.images ?? [],
      imageUrl: p.images?.[0] ?? null,
      business: biz && biz.status === "approved"
        ? { id: biz.id, name: biz.name, location: biz.location, imageUrl: biz.imageUrl }
        : null,
      variants: variants.map((v) => ({
        id: v.id, size: v.size, colour: v.colour, stockQuantity: v.stockQuantity,
      })),
    };
  }

  async listPublicBusinesses(q: PublicListQueryDto) {
    const where: Record<string, unknown> = { status: "approved" };
    if (q.search) where.name = { [Op.iLike]: `%${q.search}%` };
    if (q.location) where.location = { [Op.iLike]: `%${q.location}%` };
    if (q.category) where.category = q.category;
    const { rows, count } = await this.businesses.findAndCountAll({
      where, order: [["createdAt", "DESC"]], limit: q.limit, offset: q.skip,
    });
    const marketById = await this.marketMap(rows.map((r) => r.marketId));
    const catByKey = await this.categoryMap(rows.map((r) => r.category));
    return paginated(rows.map((b) => ({
      id: b.id, name: b.name, imageUrl: b.imageUrl ?? undefined,
      marketName: b.marketId ? marketById.get(b.marketId)?.name : undefined,
      area: b.location, location: b.location,
      categoryName: catByKey.get(b.category)?.nameBn ?? b.category,
      category: b.category,
    })), count, q);
  }

  async publicBusiness(id: string) {
    const b = await this.businesses.findOne({ where: { id, status: "approved" } });
    if (!b) throw new NotFoundException("ব্যবসা পাওয়া যায়নি");
    const [market, productCount] = await Promise.all([
      b.marketId ? this.markets.findByPk(b.marketId) : null,
      this.products.count({ where: { businessId: b.id, status: "active" } }),
    ]);
    return {
      id: b.id, name: b.name, category: b.category, location: b.location,
      imageUrl: b.imageUrl, videoUrl: b.videoUrl,
      market: market && market.status === "approved"
        ? { id: market.id, name: market.name, location: market.location }
        : null,
      productCount,
    };
  }

  async listPublicMarkets(q: PublicListQueryDto) {
    const where: Record<string, unknown> = { status: "approved" };
    if (q.search) where.name = { [Op.iLike]: `%${q.search}%` };
    if (q.location) where.location = { [Op.iLike]: `%${q.location}%` };
    const { rows, count } = await this.markets.findAndCountAll({
      where, order: [["createdAt", "DESC"]], limit: q.limit, offset: q.skip,
    });
    const counts = await this.businessCountsByMarket(rows.map((r) => r.id));
    return paginated(rows.map((m) => ({
      id: m.id, name: m.name, imageUrl: m.imageUrl ?? undefined,
      area: m.location, location: m.location, description: m.description,
      businessCount: counts.get(m.id) ?? 0,
    })), count, q);
  }

  async publicMarket(id: string) {
    const m = await this.markets.findOne({ where: { id, status: "approved" } });
    if (!m) throw new NotFoundException("মার্কেট পাওয়া যায়নি");
    const businesses = await this.businesses.findAll({
      where: { marketId: m.id, status: "approved" }, order: [["createdAt", "DESC"]],
    });
    return {
      id: m.id, name: m.name, location: m.location, description: m.description,
      imageUrl: m.imageUrl, businessCount: businesses.length,
      businesses: businesses.map((b) => ({
        id: b.id, name: b.name, location: b.location,
        imageUrl: b.imageUrl, category: b.category,
      })),
    };
  }

  async listPublicCategories() {
    await this.access.ensureSeeded();
    const rows = await this.categories.findAll({
      where: { isActive: true }, order: [["order", "ASC"], ["createdAt", "ASC"]],
    });
    return { items: rows.map((c) => shapeCategory(c)) };
  }

  async contact(dto: ContactDto) {
    const row = await this.contactMessages.create({
      name: dto.name.trim(), email: dto.email.trim().toLowerCase(),
      phone: dto.phone ? normalisePhone(dto.phone) ?? dto.phone.trim() : null,
      topic: dto.topic, orderNumber: dto.orderNumber?.trim() || null,
      message: dto.message.trim(), locale: dto.locale ?? "bn",
    } as never);
    await this.access.notifyAdmins(
      "contact_message", "নতুন যোগাযোগের মেসেজ",
      `${row.name} (${row.topic}) মেসেজ পাঠিয়েছেন।`, "/dashboard/disputes",
      { contactMessageId: row.id },
    );
    return { id: row.id, createdAt: new Date(row.get("createdAt") as Date).toISOString() };
  }

  // ---------- ব্যবসায়ী creates (session-scoped) ----------
  private async ownBusiness(user: AuthenticatedUser): Promise<Business> {
    if (user.shopId) {
      const byId = await this.businesses.findOne({ where: { id: user.shopId, ownerId: user.id } });
      if (byId) return byId;
    }
    const own = await this.businesses.findOne({
      where: { ownerId: user.id }, order: [["createdAt", "ASC"]],
    });
    if (!own)
      throw new BadRequestException("আগে আপনার ব্যবসা তৈরি করুন, তারপর পণ্য যোগ করা যাবে");
    return own;
  }

  parseVariants(raw?: string): { size?: string; colour?: string; stockQuantity?: number }[] {
    if (!raw) return [];
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch {
      throw new BadRequestException("ভ্যারিয়েন্টের তথ্য ঠিকমতো পাঠানো হয়নি");
    }
    if (!Array.isArray(parsed)) throw new BadRequestException("ভ্যারিয়েন্টের তথ্য ঠিকমতো পাঠানো হয়নি");
    return parsed.slice(0, 100).map((v) => {
      const row = (v ?? {}) as Record<string, unknown>;
      const stock = row.stockQuantity == null ? undefined : Number(row.stockQuantity);
      if (stock !== undefined && (!Number.isInteger(stock) || stock < 0))
        throw new BadRequestException("ভ্যারিয়েন্টের স্টক সঠিক সংখ্যা হতে হবে");
      return {
        size: row.size ? String(row.size).slice(0, 100) : undefined,
        colour: row.colour ? String(row.colour).slice(0, 100) : undefined,
        stockQuantity: stock,
      };
    }).filter((v) => v.size || v.colour || v.stockQuantity !== undefined);
  }

  async createProduct(user: AuthenticatedUser, dto: CreateProductDto, files: ProductFiles) {
    if (user.role !== Role.SHOPKEEPER)
      throw new ForbiddenException("শুধু ব্যবসায়ী পণ্য যোগ করতে পারবেন");
    const images = files.images ?? [];
    if (images.length < 1 || images.length > 5)
      throw new BadRequestException("পণ্যের ১ থেকে ৫টি ছবি দিন");
    assertImageSizes([images]);
    const business = await this.ownBusiness(user);
    return this.insertProduct({
      dto, images, businessId: business.id, ownerId: user.id,
      creatorId: user.id, creatorRole: user.role, actor: user,
    });
  }

  async insertProduct(args: {
    dto: CreateProductDto; images: Express.Multer.File[];
    businessId: string | null; ownerId: string | null;
    creatorId: string; creatorRole: string;
    actor: { id: string; role: string };
  }) {
    const { dto } = args;
    const variants = this.parseVariants(dto.variants);
    const product = await this.products.create({
      businessId: args.businessId, ownerId: args.ownerId,
      creatorId: args.creatorId, creatorRole: args.creatorRole,
      name: dto.name.trim(), category: dto.category,
      description: dto.description?.trim() ?? "",
      retailPrice: dto.retailPrice, wholesalePrice: dto.wholesalePrice ?? 0,
      stockQuantity: dto.stockQuantity ?? 0,
      images: args.images.map((f) => uploadedFileUrl(this.config, f)),
      status: "active",
    } as never);
    for (const v of variants) {
      await this.variants.create({
        productId: product.id, size: v.size ?? null,
        colour: v.colour ?? null, stockQuantity: v.stockQuantity ?? null,
      } as never);
    }
    await this.access.audit(args.actor, "product.create", "product", product.id, null,
      { name: product.name, businessId: args.businessId });
    return { id: product.id, name: product.name };
  }

  async myProducts(user: AuthenticatedUser) {
    const where = user.role === Role.EMPLOYEE && user.sellerId
      ? { ownerId: user.sellerId }
      : { ownerId: user.id };
    const rows = await this.products.findAll({
      where, order: [["createdAt", "DESC"]], paranoid: false,
    });
    return { items: rows.map((p) => shapeManagedProduct(p)) };
  }

  async createBusiness(user: AuthenticatedUser, dto: CreateBusinessDto, files: BusinessFiles) {
    if (user.role !== Role.SHOPKEEPER)
      throw new ForbiddenException("শুধু ব্যবসায়ী ব্যবসা তৈরি করতে পারবেন");
    const business = await this.insertBusiness({
      dto, files, ownerId: user.id, creatorId: user.id,
      creatorRole: user.role, actor: user,
    });
    const account = await this.users.findByPk(user.id);
    if (account && !account.businessId) await account.update({ businessId: business.id, sellerId: user.id });
    return { id: business.id, name: business.name };
  }

  async insertBusiness(args: {
    dto: CreateBusinessDto; files: BusinessFiles;
    ownerId: string | null; creatorId: string; creatorRole: string;
    actor: { id: string; role: string };
  }) {
    const { dto, files } = args;
    const phone = normalisePhone(dto.businessPhone);
    if (!phone) throw new BadRequestException("সঠিক ব্যবসার ফোন নম্বর দিন (01XXXXXXXXX)");
    if (!files.businessImage?.[0]) throw new BadRequestException("ব্যবসার ছবি দেওয়া বাধ্যতামূলক");
    assertImageSizes([files.businessImage]);
    const business = await this.businesses.create({
      ownerId: args.ownerId,
      name: dto.businessName.trim(), category: dto.businessCategory,
      ownerName: dto.ownerName.trim(), phone,
      location: dto.businessLocation.trim(),
      imageUrl: uploadedFileUrl(this.config, files.businessImage[0]),
      videoUrl: uploadedFileUrl(this.config, files.businessVideo?.[0]),
      videoName: files.businessVideo?.[0]?.originalname ?? null,
      status: "approved",
      creatorId: args.creatorId, creatorRole: args.creatorRole,
      decidedBy: args.creatorRole === Role.ADMIN ? args.creatorId : null,
      decidedAt: args.creatorRole === Role.ADMIN ? new Date() : null,
    } as never);
    await this.access.audit(args.actor, "business.create", "business", business.id, null,
      { name: business.name, ownerId: args.ownerId });
    return business;
  }

  async myBusinesses(user: AuthenticatedUser) {
    const ownerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const rows = await this.businesses.findAll({
      where: { ownerId }, order: [["createdAt", "DESC"]], paranoid: false,
    });
    return { items: rows.map((b) => shapeManagedBusiness(b)) };
  }

  // ---------- মার্কেট request flow ----------
  async requestMarket(user: AuthenticatedUser, dto: CreateMarketDto, files: MarketFiles) {
    if (user.role !== Role.SHOPKEEPER)
      throw new ForbiddenException("শুধু ব্যবসায়ী মার্কেটের অনুরোধ পাঠাতে পারবেন");
    if (!files.image?.[0]) throw new BadRequestException("মার্কেটের ছবি দিন");
    assertImageSizes([files.image]);
    const phone = dto.contactPhone ? normalisePhone(dto.contactPhone) : null;
    if (dto.contactPhone && !phone)
      throw new BadRequestException("সঠিক যোগাযোগের ফোন নম্বর দিন (01XXXXXXXXX)");
    const business = await this.businesses.findOne({
      where: { ownerId: user.id }, order: [["createdAt", "ASC"]],
    });
    const market = await this.markets.create({
      name: dto.name.trim(), location: dto.location.trim(),
      description: dto.description?.trim() ?? "",
      contactPhone: phone,
      imageUrl: uploadedFileUrl(this.config, files.image[0]),
      status: "pending", source: "request",
      creatorId: user.id, creatorRole: user.role,
      businessId: business?.id ?? user.shopId ?? null,
      requestedAt: new Date(),
    } as never);
    await this.access.audit(user, "market.request", "market", market.id, null,
      { name: market.name });
    await this.access.notifyAdmins(
      "market_request", "নতুন মার্কেট তৈরির অনুরোধ",
      `“${market.name}” মার্কেটের অনুরোধ এসেছে। অনুমোদন বা প্রত্যাখ্যান করুন।`,
      "/dashboard/markets", { marketId: market.id },
    );
    const account = await this.users.findByPk(user.id);
    return shapeMarketRequest(market, {
      requesterName: account?.name ?? "", businessName: business?.name,
    });
  }

  async myMarketRequests(user: AuthenticatedUser) {
    const rows = await this.markets.findAll({
      where: { creatorId: user.id, source: "request" },
      order: [["createdAt", "DESC"]],
    });
    const account = await this.users.findByPk(user.id);
    const bizById = await this.businessMap(rows.map((r) => r.businessId));
    return {
      items: rows.map((m) => shapeMarketRequest(m, {
        requesterName: account?.name ?? "",
        businessName: m.businessId ? bizById.get(m.businessId)?.name : undefined,
      })),
    };
  }

  async listMarketRequestsForAdmin() {
    const rows = await this.markets.findAll({
      where: { source: "request" }, order: [["createdAt", "DESC"]],
    });
    const userById = await this.userMap(rows.map((r) => r.creatorId));
    const bizById = await this.businessMap(rows.map((r) => r.businessId));
    return {
      items: rows.map((m) => shapeMarketRequest(m, {
        requesterName: m.creatorId ? userById.get(m.creatorId)?.name ?? "" : "",
        businessName: m.businessId ? bizById.get(m.businessId)?.name : undefined,
      })),
    };
  }

  async decideMarketRequest(admin: AuthenticatedUser, id: string, approve: boolean) {
    const market = await this.markets.findOne({ where: { id, source: "request" } });
    if (!market) throw new NotFoundException("মার্কেটের অনুরোধ পাওয়া যায়নি");
    const before = { status: market.status };
    await market.update({
      status: approve ? "approved" : "rejected",
      decidedBy: admin.id, decidedAt: new Date(),
    });
    await this.access.audit(admin, approve ? "market.approve" : "market.reject",
      "market", market.id, before, { status: market.status });
    if (market.creatorId) {
      await this.access.notify(
        market.creatorId,
        approve ? "market_approved" : "market_rejected",
        approve ? "মার্কেটের অনুরোধ অনুমোদিত হয়েছে" : "মার্কেটের অনুরোধ প্রত্যাখ্যান করা হয়েছে",
        approve
          ? `“${market.name}” মার্কেট এখন লাইভ আছে।`
          : `“${market.name}” মার্কেটের অনুরোধটি অ্যাডমিন প্রত্যাখ্যান করেছেন।`,
        "/markets", { marketId: market.id },
      );
    }
    const requester = market.creatorId ? await this.users.findByPk(market.creatorId) : null;
    const business = market.businessId ? await this.businesses.findByPk(market.businessId) : null;
    return shapeMarketRequest(market, {
      requesterName: requester?.name ?? "", businessName: business?.name,
    });
  }

  // ---------- lookup helpers ----------
  async businessMap(ids: (string | null | undefined)[]) {
    const unique = [...new Set(ids.filter((x): x is string => Boolean(x)))];
    const rows = unique.length
      ? await this.businesses.findAll({ where: { id: { [Op.in]: unique } }, paranoid: false })
      : [];
    return new Map(rows.map((r) => [r.id, r]));
  }
  async marketMap(ids: (string | null | undefined)[]) {
    const unique = [...new Set(ids.filter((x): x is string => Boolean(x)))];
    const rows = unique.length
      ? await this.markets.findAll({ where: { id: { [Op.in]: unique } }, paranoid: false })
      : [];
    return new Map(rows.map((r) => [r.id, r]));
  }
  async userMap(ids: (string | null | undefined)[]) {
    const unique = [...new Set(ids.filter((x): x is string => Boolean(x)))];
    const rows = unique.length
      ? await this.users.findAll({ where: { id: { [Op.in]: unique } }, paranoid: false })
      : [];
    return new Map(rows.map((r) => [r.id, r]));
  }
  async categoryMap(keys: (string | null | undefined)[]) {
    const unique = [...new Set(keys.filter((x): x is string => Boolean(x)))];
    const rows = unique.length
      ? await this.categories.findAll({ where: { key: { [Op.in]: unique } }, paranoid: false })
      : [];
    return new Map(rows.map((r) => [r.key, r]));
  }
  async businessCountsByMarket(marketIds: string[]) {
    const counts = new Map<string, number>();
    if (!marketIds.length) return counts;
    const rows = await this.businesses.findAll({
      where: { marketId: { [Op.in]: marketIds } }, attributes: ["marketId"],
    });
    for (const r of rows) if (r.marketId) counts.set(r.marketId, (counts.get(r.marketId) ?? 0) + 1);
    return counts;
  }

  shapeManagedMarketRow(m: Market, extra: Parameters<typeof shapeManagedMarket>[1]) {
    return shapeManagedMarket(m, extra);
  }
}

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
  coverOf, imagesOf, offerOf, shapeCategory, shapeManagedBusiness, shapeManagedMarket,
  shapeManagedProduct, shapeMarketRequest,
} from "../../common/utils/shape";
import {
  assertImages, collectImageFiles, MAX_IMAGES, uploadedFileUrl, uploadedFileUrls,
} from "../../common/utils/upload";
import type { Env } from "../../config/env.schema";
import { Business } from "../../database/models/business.model";
import { Category } from "../../database/models/category.model";
import { ContactMessage } from "../../database/models/contact-message.model";
import { Market } from "../../database/models/market.model";
import { Product } from "../../database/models/product.model";
import { ProductPriceHistory } from "../../database/models/product-price-history.model";
import { Wishlist } from "../../database/models/wishlist.model";
import { ProductVariant } from "../../database/models/product-variant.model";
import { ProductAnalyticsEvent } from "../../database/models/product-analytics-event.model";
import { BusinessFollow } from "../../database/models/business-follow.model";
import { User } from "../../database/models/user.model";
import { AccessService } from "../access/access.service";
import type {
  ContactDto, CreateBusinessDto, CreateMarketDto, CreateProductDto, PublicListQueryDto,
} from "./dto/catalog.dto";

export interface ProductFiles { images?: Express.Multer.File[]; video?: Express.Multer.File[] }
export interface BusinessFiles { businessImages?: Express.Multer.File[]; businessImage?: Express.Multer.File[]; businessVideo?: Express.Multer.File[] }
export interface MarketFiles { images?: Express.Multer.File[]; image?: Express.Multer.File[]; video?: Express.Multer.File[] }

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
    @InjectModel(ProductPriceHistory) private readonly priceHistory: typeof ProductPriceHistory,
    @InjectModel(Wishlist) private readonly wishlists: typeof Wishlist,
    @InjectModel(ProductVariant) private readonly variants: typeof ProductVariant,
    @InjectModel(Business) private readonly businesses: typeof Business,
    @InjectModel(Market) private readonly markets: typeof Market,
    @InjectModel(Category) private readonly categories: typeof Category,
    @InjectModel(ContactMessage) private readonly contactMessages: typeof ContactMessage,
    @InjectModel(User) private readonly users: typeof User,
    @InjectModel(ProductAnalyticsEvent) private readonly analyticsEvents: typeof ProductAnalyticsEvent,
    @InjectModel(BusinessFollow) private readonly businessFollows: typeof BusinessFollow,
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
    if (q.offer === "1" || q.offer === "true") {
      const now = new Date();
      where.offerPrice = { [Op.ne]: null };
      where[Op.and as never] = [
        { [Op.or]: [{ offerStartsAt: null }, { offerStartsAt: { [Op.lte]: now } }] },
        { [Op.or]: [{ offerEndsAt: null }, { offerEndsAt: { [Op.gte]: now } }] },
      ];
    }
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
    if (q.stock === "1") where.stockQuantity = { [Op.gt]: 0 };
    if (q.minPrice !== undefined || q.maxPrice !== undefined) {
      const range: Record<symbol, number> = {};
      if (q.minPrice !== undefined) range[Op.gte] = q.minPrice;
      if (q.maxPrice !== undefined) range[Op.lte] = q.maxPrice;
      where.retailPrice = range;
    }
    const order: [string, string][] =
      q.sort === "price_asc" ? [["retailPrice", "ASC"]]
      : q.sort === "price_desc" ? [["retailPrice", "DESC"]]
      : q.sort === "popular" ? [["viewCount", "DESC"]]
      : [["createdAt", "DESC"]];
    const { rows, count } = await this.products.findAndCountAll({
      where, order: order as never, limit: q.limit, offset: q.skip,
    });
    const bizById = await this.businessMap(rows.map((r) => r.businessId));
    const catByKey = await this.categoryMap(rows.map((r) => r.category));
    const prevById = await this.previousPrices(rows.map((r) => r.id));
    return paginated(rows.map((p) => ({
      id: p.id, name: p.name, price: offerOf(p).effectivePrice, ...offerOf(p),
      imageUrl: p.images?.[0] ?? undefined,
      businessName: p.businessId ? bizById.get(p.businessId)?.name : undefined,
      categoryName: catByKey.get(p.category)?.nameBn ?? p.category,
      category: p.category, description: p.description,
      stockQuantity: p.stockQuantity, images: p.images ?? [],
      wholesalePrice: Number(p.wholesalePrice), videoUrl: p.videoUrl ?? null,
      location: p.businessId ? bizById.get(p.businessId)?.location : undefined,
      latitude: p.businessId && bizById.get(p.businessId)?.latitude != null
        ? Number(bizById.get(p.businessId)!.latitude) : null,
      longitude: p.businessId && bizById.get(p.businessId)?.longitude != null
        ? Number(bizById.get(p.businessId)!.longitude) : null,
      previousPrice: prevById.get(p.id) ?? null,
      viewCount: p.viewCount ?? 0, shareCount: p.shareCount ?? 0,
    })), count, q);
  }

  /** Details visibility (bug fix, 2026-12-16): a card the owner can
   *  see must open. Public/guest = published (active) only; the
   *  owner, an employee of that business and admin may also open a
   *  pending/suspended product (e.g. from the dashboard card or the
   *  public-page link) instead of a false "not found". */
  private canViewUnpublished(
    user: AuthenticatedUser | undefined,
    ownerId: string | null | undefined,
  ): boolean {
    if (!user) return false;
    if (user.role === Role.ADMIN) return true;
    if (ownerId && user.id === ownerId) return true;
    return Boolean(ownerId && user.sellerId && user.sellerId === ownerId);
  }

  async publicProduct(id: string, user?: AuthenticatedUser) {
    const p = await this.products.findByPk(id);
    const bizRow = p?.businessId ? await this.businesses.findByPk(p.businessId) : null;
    const ownerId = p?.ownerId ?? bizRow?.ownerId ?? null;
    if (!p || (p.status !== "active" && !this.canViewUnpublished(user, ownerId)))
      throw new NotFoundException("পণ্য পাওয়া যায়নি");
    const [biz, variants, history, relatedRows] = await Promise.all([
      Promise.resolve(bizRow),
      this.variants.findAll({ where: { productId: p.id } }),
      this.priceHistory.findAll({ where: { productId: p.id }, order: [["createdAt", "DESC"]], limit: 20 }),
      // Related: same category or same business, real active only.
      this.products.findAll({
        where: {
          status: "active", id: { [Op.ne]: p.id },
          [Op.or]: [
            { category: p.category },
            ...(p.businessId ? [{ businessId: p.businessId }] : []),
          ],
        },
        order: [["createdAt", "DESC"]], limit: 10,
      }),
    ]);
    const catByKey = await this.categoryMap([p.category, ...relatedRows.map((r) => r.category)]);
    return {
      id: p.id, name: p.name, price: offerOf(p).effectivePrice, ...offerOf(p),
      retailPrice: Number(p.retailPrice), wholesalePrice: Number(p.wholesalePrice),
      category: p.category,
      categoryName: catByKey.get(p.category)?.nameBn ?? p.category,
      description: p.description,
      relatedProducts: await this.publicProductCards(relatedRows),
      stockQuantity: p.stockQuantity, images: p.images ?? [], videoUrl: p.videoUrl ?? null,
      viewCount: p.viewCount ?? 0, shareCount: p.shareCount ?? 0,
      wishlistCount: await this.wishlists.count({ where: { productId: p.id } }),
      imageUrl: p.images?.[0] ?? null,
      business: biz && (biz.status === "approved"
        || this.canViewUnpublished(user, biz.ownerId))
        ? { id: biz.id, name: biz.name, location: biz.location, imageUrl: coverOf(biz), images: imagesOf(biz), bkashNumber: biz.bkashNumber, nagadNumber: biz.nagadNumber,
            phone: biz.phone ?? null,
            email: biz.contactEmail ?? (biz.ownerId
              ? (await this.users.findByPk(biz.ownerId))?.email ?? null : null) }
        : null,
      previousPrice: history.find((h) => h.oldRetailPrice != null
        && Number(h.oldRetailPrice) !== Number(p.retailPrice))?.oldRetailPrice
        ? Number(history.find((h) => h.oldRetailPrice != null
          && Number(h.oldRetailPrice) !== Number(p.retailPrice))!.oldRetailPrice)
        : null,
      priceHistory: history.map((h) => ({
        oldRetailPrice: h.oldRetailPrice != null ? Number(h.oldRetailPrice) : null,
        newRetailPrice: Number(h.newRetailPrice),
        oldWholesalePrice: h.oldWholesalePrice != null ? Number(h.oldWholesalePrice) : null,
        newWholesalePrice: Number(h.newWholesalePrice),
        changedAt: new Date(h.get("createdAt") as Date).toISOString(),
      })),
      variants: variants.map((v) => ({
        id: v.id, size: v.size, colour: v.colour, stockQuantity: v.stockQuantity, imageUrl: v.imageUrl,
      })),
    };
  }

  /** Public product cards (list shape) for related/business lists. */
  private async publicProductCards(rows: Product[]) {
    const bizById = await this.businessMap(rows.map((r) => r.businessId));
    const catByKey = await this.categoryMap(rows.map((r) => r.category));
    const prevById = await this.previousPrices(rows.map((r) => r.id));
    return rows.map((p) => ({
      id: p.id, name: p.name, price: offerOf(p).effectivePrice, ...offerOf(p),
      imageUrl: p.images?.[0] ?? undefined, images: p.images ?? [],
      businessName: p.businessId ? bizById.get(p.businessId)?.name : undefined,
      categoryName: catByKey.get(p.category)?.nameBn ?? p.category,
      category: p.category, description: p.description,
      stockQuantity: p.stockQuantity, videoUrl: p.videoUrl ?? null,
      wholesalePrice: Number(p.wholesalePrice),
      location: p.businessId ? bizById.get(p.businessId)?.location : undefined,
      latitude: p.businessId && bizById.get(p.businessId)?.latitude != null
        ? Number(bizById.get(p.businessId)!.latitude) : null,
      longitude: p.businessId && bizById.get(p.businessId)?.longitude != null
        ? Number(bizById.get(p.businessId)!.longitude) : null,
      previousPrice: prevById.get(p.id) ?? null,
    }));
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
      id: b.id, name: b.name, imageUrl: coverOf(b) ?? undefined, images: imagesOf(b),
      marketName: b.marketId ? marketById.get(b.marketId)?.name : undefined,
      area: b.location, location: b.location,
      categoryName: catByKey.get(b.category)?.nameBn ?? b.category,
      category: b.category, videoUrl: b.videoUrl ?? null,
      latitude: b.latitude != null ? Number(b.latitude) : null,
      longitude: b.longitude != null ? Number(b.longitude) : null,
    })), count, q);
  }

  async publicBusiness(id: string, user?: AuthenticatedUser) {
    const b = await this.businesses.findByPk(id);
    if (!b || (b.status !== "approved" && !this.canViewUnpublished(user, b.ownerId)))
      throw new NotFoundException("ব্যবসা পাওয়া যায়নি");
    const [market, productRows, productTotal] = await Promise.all([
      b.marketId ? this.markets.findByPk(b.marketId) : null,
      this.products.findAll({
        where: { businessId: b.id, status: "active" },
        order: [["createdAt", "DESC"]], limit: 100,
      }),
      this.products.count({ where: { businessId: b.id, status: "active" } }),
    ]);
    const catByKey = await this.categoryMap([b.category]);
    const owner = b.ownerId ? await this.users.findByPk(b.ownerId) : null;
    return {
      id: b.id, name: b.name, category: b.category,
      phone: b.phone ?? null, email: b.contactEmail ?? owner?.email ?? null,
      ownerName: b.ownerName,
      categoryName: catByKey.get(b.category)?.nameBn ?? b.category,
      location: b.location,
      imageUrl: coverOf(b), images: imagesOf(b), videoUrl: b.videoUrl,
      market: market && market.status === "approved"
        ? { id: market.id, name: market.name, location: market.location }
        : null,
      productCount: productTotal,
      followerCount: await this.businessFollows.count({ where: { businessId: b.id } }),
      products: await this.publicProductCards(productRows),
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
      id: m.id, name: m.name, imageUrl: coverOf(m) ?? undefined, images: imagesOf(m),
      area: m.location, location: m.location, description: m.description,
      videoUrl: m.videoUrl ?? null,
      businessCount: counts.get(m.id) ?? 0,
    })), count, q);
  }

  async publicMarket(id: string, user?: AuthenticatedUser) {
    const m = await this.markets.findByPk(id);
    const requesterId = m?.creatorId ?? null;
    if (!m || (m.status !== "approved" && !this.canViewUnpublished(user, requesterId)))
      throw new NotFoundException("মার্কেট পাওয়া যায়নি");
    const businesses = await this.businesses.findAll({
      where: { marketId: m.id, status: "approved" }, order: [["createdAt", "DESC"]],
    });
    const catByKey = await this.categoryMap(businesses.map((b) => b.category));
    return {
      id: m.id, name: m.name, location: m.location, description: m.description,
      imageUrl: coverOf(m), images: imagesOf(m), videoUrl: m.videoUrl ?? null,
      businessCount: businesses.length,
      businesses: businesses.map((b) => ({
        id: b.id, name: b.name, location: b.location,
        imageUrl: coverOf(b), images: imagesOf(b), videoUrl: b.videoUrl ?? null,
        category: b.category,
        categoryName: catByKey.get(b.category)?.nameBn ?? b.category,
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

  async contact(dto: ContactDto, user?: AuthenticatedUser) {
    const topicLabels: Record<string, string> = {
      ORDER: "অর্ডার", BUSINESS_ACCOUNT: "ব্যবসায়ী অ্যাকাউন্ট", EMPLOYEE: "কর্মচারী",
      PAYMENT: "পেমেন্ট", LEDGER: "বাকির হিসাব", OTHER: "অন্যান্য",
    };
    let relatedUserId: string | null = null;
    if (dto.relatedUserId) {
      const related = await this.users.findByPk(dto.relatedUserId);
      if (related) relatedUserId = related.id;
    }
    const row = await this.contactMessages.create({
      name: dto.name.trim(), email: dto.email.trim().toLowerCase(),
      phone: dto.phone ? normalisePhone(dto.phone) ?? dto.phone.trim() : null,
      topic: dto.topic, orderNumber: dto.orderNumber?.trim() || null,
      message: dto.message.trim(), locale: dto.locale ?? "bn",
      complainantUserId: user?.id ?? null,
      relatedUserId, relation: relatedUserId ? dto.relation ?? "against" : null,
      status: "new",
    } as never);
    await this.access.notifyAdmins(
      "complaint", `নতুন অভিযোগ: ${topicLabels[row.topic] ?? row.topic}`,
      `${row.name} অভিযোগ করেছেন — বিষয়: ${topicLabels[row.topic] ?? row.topic}${row.orderNumber ? `, অর্ডার: ${row.orderNumber}` : ""}।`,
      "/dashboard/disputes",
      { contactMessageId: row.id, topic: row.topic }, "complaint.view",
    );
    return { id: row.id, createdAt: new Date(row.get("createdAt") as Date).toISOString() };
  }

  // ---------- ব্যবসায়ী creates (session-scoped) ----------
  private async ownBusiness(user: AuthenticatedUser): Promise<Business> {
    let own: Business | null = null;
    if (user.shopId)
      own = await this.businesses.findOne({ where: { id: user.shopId, ownerId: user.id } });
    own ??= await this.businesses.findOne({
      where: { ownerId: user.id }, order: [["createdAt", "ASC"]],
    });
    if (!own)
      throw new BadRequestException("আগে আপনার ব্যবসা তৈরি করুন, তারপর পণ্য যোগ করা যাবে");
    // Business approval first (user rule, 2026-12-14): pending /
    // rejected businesses cannot add products until admin approves.
    if (own.status !== "approved")
      throw new ForbiddenException(
        own.status === "rejected"
          ? "আপনার ব্যবসার অনুমোদন প্রত্যাখ্যান করা হয়েছে। তথ্য ঠিক করে আবার অনুমোদনের জন্য পাঠান।"
          : "আপনার ব্যবসা অ্যাডমিনের অনুমোদনের অপেক্ষায় আছে। অনুমোদন হলেই পণ্য যোগ করতে পারবেন।",
      );
    return own;
  }

  parseVariants(raw?: string): { size?: string; colour?: string; stockQuantity?: number; imageIndex?: number }[] {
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
        imageIndex: Number.isInteger(Number(row.imageIndex)) && row.imageIndex != null
          ? Number(row.imageIndex) : undefined,
      };
    }).filter((v) => v.size || v.colour || v.stockQuantity !== undefined);
  }

  async createProduct(user: AuthenticatedUser, dto: CreateProductDto, files: ProductFiles) {
    if (user.role !== Role.SHOPKEEPER && user.role !== Role.ADMIN)
      throw new ForbiddenException("শুধু ব্যবসায়ী বা অ্যাডমিন পণ্য যোগ করতে পারবেন");
    const images = files.images ?? [];
    assertImages(images, `পণ্যের ১ থেকে ${MAX_IMAGES}টি ছবি দিন / Add 1–${MAX_IMAGES} product photos`);
    let businessId: string | null = null;
    if (user.role === Role.SHOPKEEPER) {
      const business = await this.ownBusiness(user);
      businessId = business.id;
    } else {
      const adminBiz = user.shopId
        ? await this.businesses.findByPk(user.shopId)
        : await this.businesses.findOne({ where: { ownerId: user.id }, order: [["createdAt", "ASC"]] });
      businessId = adminBiz?.id ?? null;
    }
    return this.insertProduct({
      dto, images, video: files.video?.[0],
      businessId, ownerId: user.id,
      creatorId: user.id, creatorRole: user.role, actor: user,
    });
  }

  async insertProduct(args: {
    dto: CreateProductDto; images: Express.Multer.File[];
    video?: Express.Multer.File;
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
      offerPrice: dto.offerPrice ?? (dto.offerPercent
        ? Math.round(dto.retailPrice * (1 - dto.offerPercent / 100) * 100) / 100 : null),
      offerStartsAt: dto.offerStartsAt ? new Date(dto.offerStartsAt) : null,
      offerEndsAt: dto.offerEndsAt ? new Date(dto.offerEndsAt) : null,
      images: args.images.map((f) => uploadedFileUrl(this.config, f)),
      videoUrl: uploadedFileUrl(this.config, args.video) ?? dto.videoUrl?.trim() ?? null,
      status: args.creatorRole === Role.ADMIN ? "active" : "pending",
    } as never);
    for (const v of variants) {
      await this.variants.create({
        productId: product.id, size: v.size ?? null,
        colour: v.colour ?? null, stockQuantity: v.stockQuantity ?? null,
        imageUrl: v.imageIndex != null ? product.images?.[v.imageIndex] ?? null : null,
      } as never);
    }
    await this.recordPriceChange(product, null, null, args.actor);
    await this.access.audit(args.actor, "product.create", "product", product.id, null,
      { name: product.name, businessId: args.businessId });
    if (product.status === "pending")
      await this.access.notifyAdmins("product_pending_publish",
        "নতুন পণ্য প্রকাশের অপেক্ষায়",
        `“${product.name}” publish করার অপেক্ষায় আছে।`,
        `/dashboard/products/${product.id}`, { productId: product.id });
    if (args.businessId && product.status === "active") {
      const followers = await this.businessFollows.findAll({
        where: { businessId: args.businessId },
      }).catch(() => []);
      const business = await this.businesses.findByPk(args.businessId);
      for (const follower of followers)
        await this.access.notify(follower.userId, "followed_business_product",
          "ফলো করা ব্যবসায় নতুন পণ্য",
          `“${business?.name ?? ""}” নতুন পণ্য যোগ করেছে: ${product.name}`,
          `/products/${product.id}`, { productId: product.id, businessId: args.businessId });
    }
    return { id: product.id, name: product.name };
  }

  async notifyFollowersNewProduct(product: Product) {
    if (!product.businessId) return 0;
    const followers = await this.businessFollows.findAll({
      where: { businessId: product.businessId },
    }).catch(() => []);
    const business = await this.businesses.findByPk(product.businessId);
    for (const follower of followers)
      await this.access.notify(follower.userId, "followed_business_product",
        "ফলো করা ব্যবসায় নতুন পণ্য",
        `“${business?.name ?? ""}” নতুন পণ্য যোগ করেছে: ${product.name}`,
        `/products/${product.id}`, { productId: product.id, businessId: product.businessId });
    return followers.length;
  }

  /** Append-only price history; previous price shown only from here. */
  async recordPriceChange(
    product: Product,
    oldRetail: number | null, oldWholesale: number | null,
    actor: { id: string; role: string },
  ) {
    await this.priceHistory.create({
      productId: product.id,
      oldRetailPrice: oldRetail, newRetailPrice: Number(product.retailPrice),
      oldWholesalePrice: oldWholesale, newWholesalePrice: Number(product.wholesalePrice),
      changedBy: actor.id, changedByRole: actor.role,
    } as never).catch(() => undefined);
  }

  private async previousPrices(ids: string[]): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (!ids.length) return map;
    const rows = await this.priceHistory.findAll({
      where: { productId: ids }, order: [["createdAt", "DESC"]],
    }).catch(() => []);
    for (const h of rows)
      if (!map.has(h.productId) && h.oldRetailPrice != null)
        map.set(h.productId, Number(h.oldRetailPrice));
    return map;
  }

  /** Owner/employee updates own product price — history recorded. */
  async updateProductPrice(
    user: AuthenticatedUser, id: string,
    dto: { retailPrice?: number; wholesalePrice?: number },
  ) {
    const ownerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const product = await this.products.findOne({ where: { id, ownerId } });
    if (!product) throw new NotFoundException("পণ্য পাওয়া যায়নি");
    if (product.status === "active" && user.role !== Role.ADMIN)
      throw new ForbiddenException("প্রকাশিত পণ্য শুধু admin বদলাতে পারবে");
    const oldRetail = Number(product.retailPrice);
    const oldWholesale = Number(product.wholesalePrice);
    const patch: Record<string, unknown> = {};
    if (dto.retailPrice !== undefined) patch.retailPrice = dto.retailPrice;
    if (dto.wholesalePrice !== undefined) patch.wholesalePrice = dto.wholesalePrice;
    if (!Object.keys(patch).length) throw new BadRequestException("নতুন দাম দিন");
    await product.update(patch as never);
    if (Number(product.retailPrice) !== oldRetail || Number(product.wholesalePrice) !== oldWholesale)
      await this.recordPriceChange(product, oldRetail, oldWholesale, user);
    await this.access.audit(user, "product.price", "product", product.id,
      { retailPrice: oldRetail }, { retailPrice: Number(product.retailPrice) });
    return { id: product.id, retailPrice: Number(product.retailPrice),
      wholesalePrice: Number(product.wholesalePrice), previousPrice: oldRetail };
  }

  /** Owner update before publish only (user rule, 2026-12-16);
   *  published = admin only, server-side. Stock/order unaffected. */
  async updateOwnProduct(
    user: AuthenticatedUser, id: string,
    dto: { name?: string; category?: string; description?: string;
      retailPrice?: number; stockQuantity?: number; videoUrl?: string; variants?: string;
      offerPrice?: number | null; offerPercent?: number;
      offerStartsAt?: string | null; offerEndsAt?: string | null },
    files: ProductFiles = {},
  ) {
    const ownerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const product = await this.products.findOne({
      where: user.role === Role.ADMIN ? { id } : { id, ownerId },
    });
    if (!product) throw new NotFoundException("পণ্য পাওয়া যায়নি");
    if (product.status === "active" && user.role !== Role.ADMIN)
      throw new ForbiddenException("প্রকাশিত পণ্য শুধু admin বদলাতে পারবে");
    const oldRetail = Number(product.retailPrice);
    const patch: Record<string, unknown> = {};
    if (dto.name?.trim()) patch.name = dto.name.trim();
    if (dto.category) patch.category = dto.category;
    if (dto.description !== undefined) patch.description = dto.description;
    if (dto.retailPrice !== undefined && Number.isFinite(dto.retailPrice)) {
      patch.retailPrice = dto.retailPrice;
      patch.wholesalePrice = dto.retailPrice;
    }
    if (dto.stockQuantity !== undefined && Number.isFinite(dto.stockQuantity)) {
      patch.stockQuantity = Math.max(0, Math.floor(dto.stockQuantity));
    }
    const validImages = (files.images ?? []).filter((f) => f.size > 0);
    if (validImages.length)
      patch.images = validImages.map((f) => uploadedFileUrl(this.config, f));
    const validVideo = files.video?.[0]?.size ? files.video[0] : undefined;
    const video = uploadedFileUrl(this.config, validVideo);
    if (video || dto.videoUrl !== undefined)
      patch.videoUrl = video ?? (dto.videoUrl?.trim() || null);
    if (dto.offerPrice !== undefined || dto.offerPercent !== undefined) {
      const base = dto.retailPrice ?? Number(product.retailPrice);
      patch.offerPrice = dto.offerPrice ?? (dto.offerPercent
        ? Math.round(base * (1 - dto.offerPercent / 100) * 100) / 100 : null);
    }
    if (dto.offerStartsAt !== undefined)
      patch.offerStartsAt = dto.offerStartsAt ? new Date(dto.offerStartsAt) : null;
    if (dto.offerEndsAt !== undefined)
      patch.offerEndsAt = dto.offerEndsAt ? new Date(dto.offerEndsAt) : null;
    await product.update(patch as never);
    if (dto.variants !== undefined) {
      await this.variants.destroy({ where: { productId: product.id } });
      for (const v of this.parseVariants(dto.variants))
        await this.variants.create({
          productId: product.id, size: v.size ?? null,
          colour: v.colour ?? null, stockQuantity: v.stockQuantity ?? null,
          imageUrl: v.imageIndex != null ? product.images?.[v.imageIndex] ?? null : null,
        } as never);
    }
    if (Number(product.retailPrice) !== oldRetail)
      await this.recordPriceChange(product, oldRetail, oldRetail, user);
    await this.access.audit(user, "product.update", "product", product.id, null,
      { name: product.name, status: product.status });
    return this.myProductDetails(user, product.id);
  }

  async requestProductChange(user: AuthenticatedUser, id: string, note?: string) {
    const ownerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const product = await this.products.findOne({ where: { id, ownerId } });
    if (!product) throw new NotFoundException("পণ্য পাওয়া যায়নি");
    await this.access.notifyAdmins("product_change_request",
      "প্রকাশিত পণ্য বদলের অনুরোধ",
      `“${product.name}” বদলের অনুরোধ এসেছে।${note ? " " + note.slice(0, 200) : ""}`,
      `/dashboard/products/${product.id}`, { productId: product.id });
    return { requested: true };
  }

  /**
   * Own products for the ব্যবসায়ী dashboard (user rule, 2026-12-16):
   * backend search/filter/pagination (default 5 per page).
   * Analytics counts included ONLY for admin or users admin
   * ticked product.analytics for (per-user override wins;
   * default OFF for every role).
   */
  async myProducts(user: AuthenticatedUser, q: {
    page?: number; perPage?: number; search?: string;
    category?: string; status?: string; stock?: string;
  } = {}) {
    const ownerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    // Old rows may lack owner_id; they still belong to the owner of
    // their business, so list + details must find them (2026-12-16).
    const ownBusinessIds = user.role === Role.ADMIN ? []
      : (await this.businesses.findAll({ where: { ownerId }, attributes: ["id"] }))
        .map((b) => b.id);
    const where: Record<string, unknown> = user.role === Role.ADMIN ? {}
      : { [Op.or]: [{ ownerId }, ...(ownBusinessIds.length
          ? [{ businessId: { [Op.in]: ownBusinessIds } }] : [])] };
    if (q.search) where.name = { [Op.iLike]: `%${q.search}%` };
    if (q.category) where.category = q.category;
    if (q.status) where.status = q.status;
    if (q.stock === "in") where.stockQuantity = { [Op.gt]: 0 };
    if (q.stock === "out") where.stockQuantity = { [Op.lte]: 0 };
    const perPage = [5, 10, 20, 50].includes(Number(q.perPage)) ? Number(q.perPage) : 5;
    const page = Math.max(1, Number(q.page) || 1);
    const { rows, count } = await this.products.findAndCountAll({
      where, order: [["createdAt", "DESC"]], paranoid: false,
      limit: perPage, offset: (page - 1) * perPage,
    });
    const canAnalytics = user.role === Role.ADMIN
      || (user.permissions ?? []).includes("product.analytics");
    const items = [];
    for (const p of rows) {
      const prev = (await this.previousPrices([p.id])).get(p.id);
      items.push({
        ...shapeManagedProduct(p),
        previousPrice: prev != null && prev !== Number(p.retailPrice) ? prev : null,
        ...(canAnalytics ? {
          analytics: {
            viewCount: p.viewCount ?? 0,
            shareCount: p.shareCount ?? 0,
            wishlistCount: await this.wishlists.count({ where: { productId: p.id } }),
          },
        } : {}),
      });
    }
    return { items, total: count, page, perPage, canAnalytics };
  }

  /** Own product details page (dashboard route, 2026-12-16):
   *  ownership-scoped; analytics only with product.analytics. */
  async myProductDetails(user: AuthenticatedUser, id: string) {
    const ownerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const p = await this.products.findOne({ where: { id }, paranoid: false });
    const bizOwnerId = p?.businessId
      ? (await this.businesses.findByPk(p.businessId))?.ownerId ?? null : null;
    if (!p || (user.role !== Role.ADMIN
      && p.ownerId !== ownerId && bizOwnerId !== ownerId))
      throw new NotFoundException("পণ্য পাওয়া যায়নি");
    const [variants, history, business] = await Promise.all([
      this.variants.findAll({ where: { productId: p.id } }),
      this.priceHistory.findAll({ where: { productId: p.id }, order: [["createdAt", "DESC"]], limit: 20 }),
      p.businessId ? this.businesses.findByPk(p.businessId) : null,
    ]);
    const canAnalytics = user.role === Role.ADMIN
      || (user.permissions ?? []).includes("product.analytics");
    const prev = (await this.previousPrices([p.id])).get(p.id);
    return {
      ...shapeManagedProduct(p, { businessName: business?.name ?? null }),
      previousPrice: prev != null && prev !== Number(p.retailPrice) ? prev : null,
      business: business
        ? { id: business.id, name: business.name, location: business.location }
        : null,
      variants: variants.map((v) => ({
        id: v.id, size: v.size, colour: v.colour,
        stockQuantity: v.stockQuantity, imageUrl: v.imageUrl,
      })),
      priceHistory: history.map((h) => ({
        oldRetailPrice: h.oldRetailPrice != null ? Number(h.oldRetailPrice) : null,
        newRetailPrice: Number(h.newRetailPrice),
        oldWholesalePrice: h.oldWholesalePrice != null ? Number(h.oldWholesalePrice) : null,
        newWholesalePrice: Number(h.newWholesalePrice),
        changedAt: new Date(h.get("createdAt") as Date).toISOString(),
      })),
      canAnalytics,
      ...(canAnalytics ? {
        analytics: {
          viewCount: p.viewCount ?? 0,
          shareCount: p.shareCount ?? 0,
          wishlistCount: await this.wishlists.count({ where: { productId: p.id } }),
        },
      } : {}),
    };
  }

  // ---------- stock page (2026-12-16) ----------
  async myStock(user: AuthenticatedUser, q: {
    page?: number; perPage?: number; search?: string; category?: string; stock?: string;
  } = {}) {
    const ownerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const base: Record<string, unknown> = user.role === Role.ADMIN ? {} : { ownerId };
    const where = { ...base };
    if (q.search) where.name = { [Op.iLike]: `%${q.search}%` };
    if (q.category) where.category = q.category;
    if (q.stock === "out") where.stockQuantity = { [Op.lte]: 0 };
    if (q.stock === "low") where.stockQuantity = { [Op.between]: [1, 5] };
    if (q.stock === "in") where.stockQuantity = { [Op.gt]: 5 };
    const perPage = [5, 10, 20, 50].includes(Number(q.perPage)) ? Number(q.perPage) : 5;
    const page = Math.max(1, Number(q.page) || 1);
    const [{ rows, count }, total, out, low] = await Promise.all([
      this.products.findAndCountAll({
        where, order: [["stockQuantity", "ASC"]], limit: perPage, offset: (page - 1) * perPage,
      }),
      this.products.count({ where: base }),
      this.products.count({ where: { ...base, stockQuantity: { [Op.lte]: 0 } } }),
      this.products.count({ where: { ...base, stockQuantity: { [Op.between]: [1, 5] } } }),
    ]);
    const items = [];
    for (const p of rows) {
      const variants = await this.variants.findAll({ where: { productId: p.id } });
      items.push({
        id: p.id, name: p.name, image: p.images?.[0] ?? null, category: p.category,
        stockQuantity: p.stockQuantity, status: p.status,
        variants: variants.map((v) => ({ size: v.size, colour: v.colour, stockQuantity: v.stockQuantity })),
      });
    }
    return {
      items, total: count, page, perPage,
      summary: { totalProducts: total, inStock: total - out, stockOut: out, lowStock: low },
    };
  }

  /** Stock-in / adjustment with audit history. */
  async adjustStock(user: AuthenticatedUser, id: string, delta: number) {
    const ownerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const product = await this.products.findOne({
      where: user.role === Role.ADMIN ? { id } : { id, ownerId },
    });
    if (!product) throw new NotFoundException("পণ্যটি পাওয়া যায়নি");
    const before = product.stockQuantity;
    const after = Math.max(0, before + Math.trunc(delta || 0));
    await product.update({ stockQuantity: after });
    await this.access.audit(user, "stock.adjust", "product", product.id,
      { stockQuantity: before }, { stockQuantity: after });
    return { id: product.id, stockQuantity: after };
  }

  // ---------- analytics + wishlist (2026-12-16) ----------
  private readonly viewSeen = new Map<string, number>();

  /** Details opened: +1 view, same viewer+product deduped 30 min.
   *  The event saves WHO viewed (user_id; guest = NULL) so the
   *  ব্যবসায়ী analytics page can list them (2026-12-16). */
  async recordProductView(id: string, viewerKey: string, user?: AuthenticatedUser) {
    const product = await this.products.findByPk(id);
    if (!product) throw new NotFoundException("পণ্যটি পাওয়া যায়নি");
    const key = `${viewerKey}:${id}`;
    const now = Date.now();
    if ((this.viewSeen.get(key) ?? 0) < now - 30 * 60 * 1000) {
      this.viewSeen.set(key, now);
      await product.increment("viewCount");
      await this.analyticsEvents.create({
        productId: id, userId: user?.id ?? null, type: "view",
      } as never).catch(() => undefined);
    }
    return { viewCount: (product.viewCount ?? 0) + 1 };
  }

  async recordProductShare(id: string, user?: AuthenticatedUser) {
    const product = await this.products.findByPk(id);
    if (!product) throw new NotFoundException("পণ্যটি পাওয়া যায়নি");
    await product.increment("shareCount");
    await this.analyticsEvents.create({
      productId: id, userId: user?.id ?? null, type: "share",
    } as never).catch(() => undefined);
    return { shareCount: (product.shareCount ?? 0) + 1 };
  }

  /**
   * WHO viewed / shared / wishlisted (user rule, 2026-12-16).
   * Server-side gate: own product (admin any) AND product.analytics
   * permission (admin always). No phone/email — photo, name, role,
   * date/time only; guests are "অতিথি" (userId null).
   */
  async productAnalyticsPeople(
    user: AuthenticatedUser, id: string,
    q: { type?: string; page?: number; perPage?: number; search?: string } = {},
  ) {
    const ownerId = user.role === Role.EMPLOYEE && user.sellerId ? user.sellerId : user.id;
    const product = await this.products.findOne({
      where: user.role === Role.ADMIN ? { id } : { id, ownerId },
      paranoid: false,
    });
    if (!product) throw new NotFoundException("পণ্য পাওয়া যায়নি");
    const canAnalytics = user.role === Role.ADMIN
      || (user.permissions ?? []).includes("product.analytics");
    if (!canAnalytics)
      throw new ForbiddenException(
        "এই analytics দেখার access admin-এর কাছ থেকে নিতে হবে (product.analytics permission)");
    const type = ["view", "share", "wishlist"].includes(q.type ?? "") ? q.type! : "view";
    const perPage = [5, 10, 20, 50].includes(Number(q.perPage)) ? Number(q.perPage) : 5;
    const page = Math.max(1, Number(q.page) || 1);
    const rows = type === "wishlist"
      ? await this.wishlists.findAll({
          where: { productId: id }, order: [["createdAt", "DESC"]],
        }).then((list) => list.map((w) => ({
          userId: w.userId as string | null,
          at: new Date(w.createdAt).toISOString(),
        })))
      : await this.analyticsEvents.findAll({
          where: { productId: id, type }, order: [["createdAt", "DESC"]],
        }).then((list) => list.map((e) => ({
          userId: e.userId,
          at: new Date(e.createdAt).toISOString(),
        })));
    const userIds = [...new Set(rows.map((r) => r.userId).filter(Boolean))] as string[];
    const people = userIds.length
      ? await this.users.findAll({ where: { id: userIds }, paranoid: false })
      : [];
    const byId = new Map(people.map((u) => [u.id, u]));
    let items = rows.map((r) => {
      const person = r.userId ? byId.get(r.userId) : undefined;
      return {
        userId: r.userId,
        guest: !person,
        name: person?.name ?? null,
        imageUrl: person?.imageUrl ?? null,
        role: person?.role ?? null,
        at: r.at,
      };
    });
    const needle = (q.search ?? "").trim().toLowerCase();
    if (needle)
      items = items.filter((i) =>
        (i.name ?? "অতিথি guest").toLowerCase().includes(needle));
    const total = items.length;
    return {
      type, total, page, perPage,
      counts: {
        viewCount: product.viewCount ?? 0,
        shareCount: product.shareCount ?? 0,
        wishlistCount: await this.wishlists.count({ where: { productId: id } }),
      },
      items: items.slice((page - 1) * perPage, page * perPage),
    };
  }

  async toggleWishlist(user: AuthenticatedUser, id: string) {
    const product = await this.products.findByPk(id);
    if (!product) throw new NotFoundException("পণ্যটি পাওয়া যায়নি");
    const existing = await this.wishlists.findOne({ where: { userId: user.id, productId: id } });
    if (existing) await existing.destroy();
    else await this.wishlists.create({ userId: user.id, productId: id } as never);
    return {
      wishlisted: !existing,
      wishlistCount: await this.wishlists.count({ where: { productId: id } }),
    };
  }

  async myWishlistIds(user: AuthenticatedUser) {
    const rows = await this.wishlists.findAll({ where: { userId: user.id } });
    return { productIds: rows.map((r) => r.productId) };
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
    return { id: business.id, name: business.name, status: business.status };
  }

  /** Owner fixes a rejected/pending business and resubmits it. */
  async resubmitBusiness(user: AuthenticatedUser, id: string, dto: CreateBusinessDto, files: BusinessFiles) {
    const business = await this.businesses.findOne({ where: { id, ownerId: user.id } });
    if (!business) throw new NotFoundException("ব্যবসাটি পাওয়া যায়নি");
    if (business.status === "approved")
      throw new BadRequestException("ব্যবসাটি আগেই অনুমোদিত আছে");
    const phone = normalisePhone(dto.businessPhone);
    if (!phone) throw new BadRequestException("সঠিক ব্যবসার ফোন নম্বর দিন (01XXXXXXXXX)");
    const patch: Record<string, unknown> = {
      name: dto.businessName.trim(), category: dto.businessCategory,
      ownerName: dto.ownerName.trim(), phone, location: dto.businessLocation.trim(),
      contactEmail: dto.businessEmail?.trim().toLowerCase() || null,
      latitude: dto.latitude ?? null, longitude: dto.longitude ?? null,
      status: "pending", decidedBy: null, decidedAt: null,
    };
    const resubmitImages = collectImageFiles(files, "businessImages", "businessImage");
    if (resubmitImages.length) {
      assertImages(resubmitImages);
      patch.images = uploadedFileUrls(this.config, resubmitImages);
      patch.imageUrl = (patch.images as string[])[0];
    }
    if (files.businessVideo?.[0]) {
      patch.videoUrl = uploadedFileUrl(this.config, files.businessVideo[0]);
      patch.videoName = files.businessVideo[0].originalname ?? null;
    }
    await business.update(patch as never);
    await this.access.audit(user, "business.resubmit", "business", business.id, null,
      { name: business.name });
    await this.access.notifyAdmins(
      "business_approval", "ব্যবসা অনুমোদনের অনুরোধ আবার এসেছে",
      `“${business.name}” (${business.category}, ${business.location}) আবার অনুমোদনের জন্য পাঠানো হয়েছে।`,
      "/dashboard/businesses", { businessId: business.id }, "business.approve",
    );
    return { id: business.id, name: business.name, status: business.status };
  }

  async insertBusiness(args: {
    dto: CreateBusinessDto; files: BusinessFiles;
    ownerId: string | null; creatorId: string; creatorRole: string;
    actor: { id: string; role: string };
  }) {
    const { dto, files } = args;
    const phone = normalisePhone(dto.businessPhone);
    if (!phone) throw new BadRequestException("সঠিক ব্যবসার ফোন নম্বর দিন (01XXXXXXXXX)");
    const businessImages = collectImageFiles(files, "businessImages", "businessImage");
    assertImages(businessImages, "ব্যবসার অন্তত একটি ছবি দেওয়া বাধ্যতামূলক / At least one business photo is required");
    const businessImageUrls = uploadedFileUrls(this.config, businessImages);
    const business = await this.businesses.create({
      ownerId: args.ownerId,
      name: dto.businessName.trim(), category: dto.businessCategory,
      ownerName: dto.ownerName.trim(), phone,
      contactEmail: dto.businessEmail?.trim().toLowerCase() || null,
      latitude: dto.latitude ?? null, longitude: dto.longitude ?? null,
      location: dto.businessLocation.trim(),
      imageUrl: businessImageUrls[0], images: businessImageUrls,
      videoUrl: uploadedFileUrl(this.config, files.businessVideo?.[0]),
      videoName: files.businessVideo?.[0]?.originalname ?? null,
      // Approval first (user rule, 2026-12-14): a ব্যবসায়ী-created
      // business is PENDING until admin approves; admin-created
      // is approved immediately (admin is the approver).
      status: args.creatorRole === Role.ADMIN ? "approved" : "pending",
      creatorId: args.creatorId, creatorRole: args.creatorRole,
      decidedBy: args.creatorRole === Role.ADMIN ? args.creatorId : null,
      decidedAt: args.creatorRole === Role.ADMIN ? new Date() : null,
    } as never);
    await this.access.audit(args.actor, "business.create", "business", business.id, null,
      { name: business.name, ownerId: args.ownerId, status: business.status });
    if (business.status === "pending") {
      const owner = args.ownerId ? await this.users.findByPk(args.ownerId) : null;
      await this.access.notifyAdmins(
        "business_approval", "নতুন ব্যবসা অনুমোদনের অনুরোধ",
        `“${business.name}” — মালিক: ${owner?.name ?? business.ownerName}, ফোন: ${business.phone}, ইমেইল: ${business.contactEmail ?? owner?.email ?? ""}, ক্যাটাগরি: ${business.category}, লোকেশন: ${business.location}। অনুমোদন বা প্রত্যাখ্যান করুন।`,
        "/dashboard/businesses", { businessId: business.id }, "business.approve",
      );
    }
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
    const marketImages = collectImageFiles(files, "images", "image");
    assertImages(marketImages, "মার্কেটের অন্তত একটি ছবি দিন / Add at least one market photo");
    const marketImageUrls = uploadedFileUrls(this.config, marketImages);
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
      imageUrl: marketImageUrls[0], images: marketImageUrls,
      videoUrl: uploadedFileUrl(this.config, files.video?.[0]) ?? dto.videoUrl?.trim() ?? null,
      status: "pending", source: "request",
      creatorId: user.id, creatorRole: user.role,
      businessId: business?.id ?? user.shopId ?? null,
      requestedAt: new Date(),
    } as never);
    await this.access.audit(user, "market.request", "market", market.id, null,
      { name: market.name });
    const account = await this.users.findByPk(user.id);
    await this.access.notifyAdmins(
      "market_request", "নতুন মার্কেট তৈরির অনুরোধ",
      `“${market.name}” মার্কেটের অনুরোধ এসেছে — লোকেশন: ${market.location}, ফোন: ${market.contactPhone ?? ""}, অনুরোধকারী: ${account?.name ?? ""} (${account?.email ?? ""})। অনুমোদন বা প্রত্যাখ্যান করুন।`,
      "/dashboard/markets", { marketId: market.id },
    );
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

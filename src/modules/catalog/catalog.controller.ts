import {
  Body, Controller, Get, Headers, Param, Patch, Post, Query, Req, UploadedFiles, UseInterceptors,
} from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { InjectModel } from "@nestjs/sequelize";
import { ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "../../common/constants/roles";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { RequirePermission } from "../../common/decorators/require-permission.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { shapeSubscriptionPlan } from "../../common/utils/shape";
import { catalogUploadOptions } from "../../common/utils/upload";
import { SubscriptionPlan } from "../../database/models/subscription-plan.model";
import { CatalogService, type BusinessFiles, type MarketFiles, type ProductFiles } from "./catalog.service";
import {
  ContactDto, CreateBusinessDto, CreateMarketDto, CreateProductDto, PublicListQueryDto, UpdateProductPriceDto,
} from "./dto/catalog.dto";

@ApiTags("products")
@Controller("products")
export class ProductsController {
  constructor(private readonly catalog: CatalogService) {}

  @Public() @Get()
  @ApiOperation({ summary: "Public products (active only, public fields; search/location/category)" })
  list(@Query() q: PublicListQueryDto) { return this.catalog.listPublicProducts(q); }

  @Get("mine") @ApiCookieAuth()
  @ApiOperation({ summary: "Own products: search/filter/pagination, analytics if permitted" })
  mine(
    @CurrentUser() user: AuthenticatedUser,
    @Query("page") page?: string, @Query("perPage") perPage?: string,
    @Query("search") search?: string, @Query("category") category?: string,
    @Query("status") status?: string, @Query("stock") stock?: string,
  ) {
    return this.catalog.myProducts(user, {
      page: Number(page) || undefined, perPage: Number(perPage) || undefined,
      search, category, status, stock,
    });
  }

  @Get("mine/:id") @ApiCookieAuth()
  @ApiOperation({ summary: "Own product details (dashboard details page; analytics if permitted)" })
  myDetails(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.catalog.myProductDetails(user, id);
  }

  @Get("stock/mine") @ApiCookieAuth()
  myStock(
    @CurrentUser() user: AuthenticatedUser,
    @Query("page") page?: string, @Query("perPage") perPage?: string,
    @Query("search") search?: string, @Query("category") category?: string,
    @Query("stock") stock?: string,
  ) {
    return this.catalog.myStock(user, {
      page: Number(page) || undefined, perPage: Number(perPage) || undefined,
      search, category, stock,
    });
  }

  @Post(":id/stock") @ApiCookieAuth() @Roles(Role.SHOPKEEPER, Role.EMPLOYEE, Role.ADMIN)
  adjustStock(
    @CurrentUser() user: AuthenticatedUser, @Param("id") id: string,
    @Body() dto: { delta: number },
  ) { return this.catalog.adjustStock(user, id, dto.delta); }

  @Get("wishlist/mine") @ApiCookieAuth()
  myWishlist(@CurrentUser() user: AuthenticatedUser) {
    return this.catalog.myWishlistIds(user);
  }

  @Public() @Post(":id/view")
  recordView(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param("id") id: string,
    @Headers("x-viewer-key") viewerKey: string | undefined,
    @Req() req: { ip?: string },
  ) { return this.catalog.recordProductView(id, viewerKey || req.ip || "anon", user); }

  @Public() @Post(":id/share")
  recordShare(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param("id") id: string,
  ) { return this.catalog.recordProductShare(id, user); }

  @Get("mine/:id/analytics") @ApiCookieAuth()
  @ApiOperation({ summary: "Who viewed/shared/wishlisted — product.analytics permission, server-side" })
  myAnalytics(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Query("type") type?: string, @Query("page") page?: string,
    @Query("perPage") perPage?: string, @Query("search") search?: string,
  ) {
    return this.catalog.productAnalyticsPeople(user, id, {
      type, page: Number(page) || undefined,
      perPage: Number(perPage) || undefined, search,
    });
  }

  @Post(":id/wishlist") @ApiCookieAuth()
  toggleWishlist(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.catalog.toggleWishlist(user, id);
  }

  @Public() @Get(":id")
  @ApiOperation({ summary: "Public product details (active only)" })
  details(@CurrentUser() user: AuthenticatedUser | undefined, @Param("id") id: string) {
    return this.catalog.publicProduct(id, user);
  }

  @Post() @ApiCookieAuth() @Roles(Role.SHOPKEEPER, Role.ADMIN) @RequirePermission("product.create")
  @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "ব্যবসায়ী adds a product (pending publish; admin publishes)" })
  @UseInterceptors(FileFieldsInterceptor([{ name: "images", maxCount: 10 }, { name: "video", maxCount: 1 }], catalogUploadOptions))
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateProductDto,
    @UploadedFiles() files: ProductFiles,
  ) { return this.catalog.createProduct(user, dto, files ?? {}); }

  @Patch(":id/price") @ApiCookieAuth() @Roles(Role.SHOPKEEPER, Role.EMPLOYEE)
  @ApiOperation({ summary: "Owner price update before publish only (published = admin)" })
  updatePrice(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdateProductPriceDto,
  ) { return this.catalog.updateProductPrice(user, id, dto); }

  @Patch(":id") @ApiCookieAuth() @Roles(Role.SHOPKEEPER, Role.EMPLOYEE, Role.ADMIN)
  @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "Owner product update before publish; published blocked server-side" })
  @UseInterceptors(FileFieldsInterceptor([{ name: "images", maxCount: 10 }, { name: "video", maxCount: 1 }], catalogUploadOptions))
  updateOwn(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: Record<string, string>,
    @UploadedFiles() files: ProductFiles,
  ) {
    return this.catalog.updateOwnProduct(user, id, {
      name: dto.name, category: dto.category, description: dto.description,
      retailPrice: dto.retailPrice !== undefined && dto.retailPrice !== "" ? Number(dto.retailPrice) : undefined,
      stockQuantity: dto.stockQuantity !== undefined && dto.stockQuantity !== "" ? Number(dto.stockQuantity) : undefined,
      videoUrl: dto.videoUrl, variants: dto.variants,
      offerPrice: dto.offerPrice !== undefined && dto.offerPrice !== ""
        ? Number(dto.offerPrice) : undefined,
      offerPercent: dto.offerPercent ? Number(dto.offerPercent) : undefined,
      offerStartsAt: dto.offerStartsAt, offerEndsAt: dto.offerEndsAt,
    }, files ?? {});
  }

  @Post(":id/request-change") @ApiCookieAuth() @Roles(Role.SHOPKEEPER, Role.EMPLOYEE)
  @ApiOperation({ summary: "Ask admin to change a published product" })
  requestChange(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: { note?: string },
  ) { return this.catalog.requestProductChange(user, id, body?.note); }
}

@ApiTags("businesses")
@Controller("businesses")
export class BusinessesController {
  constructor(private readonly catalog: CatalogService) {}

  @Public() @Get()
  @ApiOperation({ summary: "Public businesses (approved only, public fields)" })
  list(@Query() q: PublicListQueryDto) { return this.catalog.listPublicBusinesses(q); }

  @Get("mine") @ApiCookieAuth()
  @ApiOperation({ summary: "Own businesses with honest status" })
  mine(@CurrentUser() user: AuthenticatedUser) { return this.catalog.myBusinesses(user); }

  @Public() @Get(":id")
  @ApiOperation({ summary: "Public business details (approved only)" })
  details(@CurrentUser() user: AuthenticatedUser | undefined, @Param("id") id: string) {
    return this.catalog.publicBusiness(id, user);
  }

  @Post() @ApiCookieAuth() @Roles(Role.SHOPKEEPER) @RequirePermission("business.create")
  @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "ব্যবসায়ী creates a business (ব্যবসার তথ্য, photo required, video optional)" })
  @UseInterceptors(FileFieldsInterceptor([
    { name: "businessImages", maxCount: 10 }, { name: "businessImage", maxCount: 1 }, { name: "businessVideo", maxCount: 1 },
  ], catalogUploadOptions))
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateBusinessDto,
    @UploadedFiles() files: BusinessFiles,
  ) { return this.catalog.createBusiness(user, dto, files ?? {}); }

  @Post(":id/resubmit") @ApiCookieAuth() @Roles(Role.SHOPKEEPER) @RequirePermission("business.update")
  @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "Owner fixes a rejected/pending business and resubmits for approval" })
  @UseInterceptors(FileFieldsInterceptor([
    { name: "businessImages", maxCount: 10 }, { name: "businessImage", maxCount: 1 }, { name: "businessVideo", maxCount: 1 },
  ], catalogUploadOptions))
  resubmit(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: CreateBusinessDto,
    @UploadedFiles() files: BusinessFiles,
  ) { return this.catalog.resubmitBusiness(user, id, dto, files ?? {}); }
}

@ApiTags("markets")
@Controller("markets")
export class MarketsController {
  constructor(private readonly catalog: CatalogService) {}

  @Public() @Get()
  @ApiOperation({ summary: "Public markets (approved only)" })
  list(@Query() q: PublicListQueryDto) { return this.catalog.listPublicMarkets(q); }

  @Post("requests") @ApiCookieAuth() @Roles(Role.SHOPKEEPER) @RequirePermission("market.request")
  @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "ব্যবসায়ী sends a market creation REQUEST (pending until admin approves)" })
  @UseInterceptors(FileFieldsInterceptor([{ name: "images", maxCount: 10 }, { name: "image", maxCount: 1 }, { name: "video", maxCount: 1 }], catalogUploadOptions))
  request(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateMarketDto,
    @UploadedFiles() files: MarketFiles,
  ) { return this.catalog.requestMarket(user, dto, files ?? {}); }

  @Get("requests/mine") @ApiCookieAuth()
  @ApiOperation({ summary: "Own market requests with status" })
  myRequests(@CurrentUser() user: AuthenticatedUser) {
    return this.catalog.myMarketRequests(user);
  }

  @Get("requests") @ApiCookieAuth() @Roles(Role.ADMIN) @RequirePermission("market.approve")
  @ApiOperation({ summary: "Admin: all market requests (pending + decided, newest first)" })
  requests() { return this.catalog.listMarketRequestsForAdmin(); }

  @Post("requests/:id/approve") @ApiCookieAuth() @Roles(Role.ADMIN) @RequirePermission("market.approve")
  approve(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.catalog.decideMarketRequest(user, id, true);
  }

  @Post("requests/:id/reject") @ApiCookieAuth() @Roles(Role.ADMIN) @RequirePermission("market.approve")
  reject(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.catalog.decideMarketRequest(user, id, false);
  }

  @Public() @Get(":id")
  @ApiOperation({ summary: "Public market details with its approved businesses" })
  details(@CurrentUser() user: AuthenticatedUser | undefined, @Param("id") id: string) {
    return this.catalog.publicMarket(id, user);
  }
}

@ApiTags("public")
@Controller()
export class PublicController {
  constructor(
    private readonly catalog: CatalogService,
    @InjectModel(SubscriptionPlan) private readonly plans: typeof SubscriptionPlan,
  ) {}

  @Public() @Get("subscription-plans")
  @ApiOperation({ summary: "Public subscription plans (active only; ?location=packages|landing)" })
  async subscriptionPlans(@Query("location") location?: string) {
    const where = location === "landing"
      ? { isActive: true, showOnLanding: true }
      : { isActive: true, showOnPackagesPage: true };
    const rows = await this.plans.findAll({
      where, order: [["order", "ASC"], ["createdAt", "ASC"]],
    });
    return { items: rows.map((p) => shapeSubscriptionPlan(p)) };
  }

  @Public() @Get("public/stats")
  @ApiOperation({ summary: "Landing hero counts (real approved/active totals)" })
  stats() { return this.catalog.publicStats(); }

  @Public() @Get("categories")
  @ApiOperation({ summary: "Public active categories (admin-managed)" })
  categories() { return this.catalog.listPublicCategories(); }

  @Public() @Post("contact")
  @ApiOperation({ summary: "Contact message (stored + admin notified)" })
  contact(@CurrentUser() user: AuthenticatedUser | undefined, @Body() dto: ContactDto) {
    return this.catalog.contact(dto, user);
  }
}

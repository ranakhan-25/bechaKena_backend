import { Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { Business } from "../../database/models/business.model";
import { Category } from "../../database/models/category.model";
import { ContactMessage } from "../../database/models/contact-message.model";
import { Market } from "../../database/models/market.model";
import { Product } from "../../database/models/product.model";
import { ProductPriceHistory } from "../../database/models/product-price-history.model";
import { ProductVariant } from "../../database/models/product-variant.model";
import { ProductAnalyticsEvent } from "../../database/models/product-analytics-event.model";
import { BusinessFollow } from "../../database/models/business-follow.model";
import { SubscriptionPlan } from "../../database/models/subscription-plan.model";
import { User } from "../../database/models/user.model";
import { Wishlist } from "../../database/models/wishlist.model";
import {
  BusinessesController, MarketsController, ProductsController, PublicController,
} from "./catalog.controller";
import { CatalogService } from "./catalog.service";

@Module({
  imports: [SequelizeModule.forFeature([
    Product, ProductVariant, ProductPriceHistory, Wishlist, Business, Market, Category, ContactMessage, User, SubscriptionPlan,
    ProductAnalyticsEvent, BusinessFollow,
  ])],
  controllers: [ProductsController, BusinessesController, MarketsController, PublicController],
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}

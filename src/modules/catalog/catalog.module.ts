import { Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { Business } from "../../database/models/business.model";
import { Category } from "../../database/models/category.model";
import { ContactMessage } from "../../database/models/contact-message.model";
import { Market } from "../../database/models/market.model";
import { Product } from "../../database/models/product.model";
import { ProductVariant } from "../../database/models/product-variant.model";
import { User } from "../../database/models/user.model";
import {
  BusinessesController, MarketsController, ProductsController, PublicController,
} from "./catalog.controller";
import { CatalogService } from "./catalog.service";

@Module({
  imports: [SequelizeModule.forFeature([
    Product, ProductVariant, Business, Market, Category, ContactMessage, User,
  ])],
  controllers: [ProductsController, BusinessesController, MarketsController, PublicController],
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}

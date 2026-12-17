import { Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { BakiCustomer } from "../../database/models/baki-customer.model";
import { BakiEntry } from "../../database/models/baki-entry.model";
import { Business } from "../../database/models/business.model";
import { Order } from "../../database/models/order.model";
import { Product } from "../../database/models/product.model";
import { BakiController } from "./baki.controller";
import { BakiService } from "./baki.service";

@Module({
  imports: [SequelizeModule.forFeature([BakiCustomer, BakiEntry, Order, Business, Product])],
  controllers: [BakiController],
  providers: [BakiService],
  exports: [BakiService],
})
export class BakiModule {}

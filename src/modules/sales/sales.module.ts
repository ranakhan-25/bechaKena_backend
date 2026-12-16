import { Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { Order } from "../../database/models/order.model";
import { Product } from "../../database/models/product.model";
import { Sale } from "../../database/models/sale.model";
import { User } from "../../database/models/user.model";
import { BakiModule } from "../baki/baki.module";
import { SalesController } from "./sales.controller";
import { SalesService } from "./sales.service";

@Module({
  imports: [SequelizeModule.forFeature([Sale, Order, Product, User]), BakiModule],
  controllers: [SalesController],
  providers: [SalesService],
})
export class SalesModule {}

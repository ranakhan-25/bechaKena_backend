import { Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { Business } from "../../database/models/business.model";
import { Order } from "../../database/models/order.model";
import { Product } from "../../database/models/product.model";
import { OrdersController } from "./orders.controller";
import { OrdersService } from "./orders.service";

@Module({
  imports: [SequelizeModule.forFeature([Order, Product, Business])],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}

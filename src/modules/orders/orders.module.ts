import { Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { Business } from "../../database/models/business.model";
import { Order } from "../../database/models/order.model";
import { Product } from "../../database/models/product.model";
import { User } from "../../database/models/user.model";
import { OrdersController } from "./orders.controller";
import { OrdersService } from "./orders.service";
import { SslcommerzService } from "./sslcommerz.service";

@Module({
  imports: [SequelizeModule.forFeature([Order, Product, Business, User])],
  controllers: [OrdersController],
  providers: [OrdersService, SslcommerzService],
})
export class OrdersModule {}

import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { SequelizeModule } from "@nestjs/sequelize";
import { Business } from "../../database/models/business.model";
import { Conversation } from "../../database/models/conversation.model";
import { Message } from "../../database/models/message.model";
import { Product } from "../../database/models/product.model";
import { User } from "../../database/models/user.model";
import { MessagingController } from "./messaging.controller";
import { MessagingGateway } from "./messaging.gateway";
import { MessagingService } from "./messaging.service";

@Module({
  imports: [
    SequelizeModule.forFeature([Conversation, Message, Product, Business, User]),
    JwtModule.register({}),
  ],
  controllers: [MessagingController],
  providers: [MessagingService, MessagingGateway],
})
export class MessagingModule {}

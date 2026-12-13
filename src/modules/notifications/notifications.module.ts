import { Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { Notification } from "../../database/models/notification.model";
import { NotificationsController } from "./notifications.controller";
@Module({ imports: [SequelizeModule.forFeature([Notification])], controllers: [NotificationsController] })
export class NotificationsModule {}

import { Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { EmployeeJoinRequest } from "../../database/models/employee-join-request.model";
import { Notification } from "../../database/models/notification.model";
import { User } from "../../database/models/user.model";
import { AuthModule } from "../auth/auth.module";
import { EmployeesController } from "./employees.controller";
import { EmployeesService } from "./employees.service";
@Module({
  imports: [AuthModule, SequelizeModule.forFeature([EmployeeJoinRequest, User, Notification])],
  controllers: [EmployeesController], providers: [EmployeesService],
})
export class EmployeesModule {}

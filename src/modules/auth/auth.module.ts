import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { SequelizeModule } from "@nestjs/sequelize";
import { Business } from "../../database/models/business.model";
import { EmployeeJoinRequest } from "../../database/models/employee-join-request.model";
import { Notification } from "../../database/models/notification.model";
import { OtpCode } from "../../database/models/otp-code.model";
import { RefreshToken } from "../../database/models/refresh-token.model";
import { User } from "../../database/models/user.model";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { GoogleService } from "./google.service";
import { JwtStrategy } from "./jwt.strategy";
import { OtpDeliveryService } from "./otp-delivery.service";
import { OtpService } from "./otp.service";
import { TokenService } from "./token.service";

@Module({
  imports: [
    PassportModule, JwtModule.register({}),
    SequelizeModule.forFeature([User, Business, EmployeeJoinRequest, OtpCode, RefreshToken, Notification]),
  ],
  controllers: [AuthController],
  providers: [AuthService, TokenService, OtpService, OtpDeliveryService, GoogleService, JwtStrategy],
  exports: [JwtModule, AuthService, TokenService, OtpDeliveryService],
})
export class AuthModule {}

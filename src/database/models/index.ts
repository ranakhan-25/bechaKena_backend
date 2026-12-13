import type { ModelCtor } from "sequelize-typescript";
import { Business } from "./business.model";
import { EmployeeJoinRequest } from "./employee-join-request.model";
import { Notification } from "./notification.model";
import { OtpCode } from "./otp-code.model";
import { RefreshToken } from "./refresh-token.model";
import { User } from "./user.model";
export { Business, EmployeeJoinRequest, Notification, OtpCode, RefreshToken, User };
export const databaseModels: ModelCtor[] = [User, Business, EmployeeJoinRequest, OtpCode, RefreshToken, Notification];

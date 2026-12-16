import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsEmail, IsNumber, IsEnum, IsOptional, IsString, MinLength } from "class-validator";
import { Role } from "../../../common/constants/roles";
import { OtpPurpose } from "../../../database/models/otp-code.model";

export class RegisterDto {
  @ApiProperty() @IsString() @MinLength(2) name!: string;
  @ApiProperty() @IsString() phone!: string;
  @ApiProperty() @IsEmail() email!: string;
  @ApiProperty() @IsString() @MinLength(6) password!: string;
  @ApiProperty({ enum: Role }) @IsEnum(Role) role!: Role;
  @ApiPropertyOptional() @IsOptional() @IsString() businessName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() businessCategory?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() ownerName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() businessPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() businessLocation?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() businessEmail?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() businessLatitude?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() businessLongitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() businessPassword?: string;
  /** Admin invite secret (production admin registration only). */
  @ApiPropertyOptional() @IsOptional() @IsString() adminSecret?: string;
}
export class LoginDto {
  @ApiProperty() @IsString() identifier!: string;
  @ApiProperty() @IsString() password!: string;
  /** Built-in role key or admin-created dynamic role key. */
  @ApiProperty() @IsString() @MinLength(1) role!: string;
}
export class SendOtpDto {
  @ApiProperty() @IsString() phone!: string;
  @ApiProperty({ enum: OtpPurpose }) @IsEnum(OtpPurpose) purpose!: OtpPurpose;
  @ApiPropertyOptional() @IsOptional() @IsString() role?: string;
}
export class VerifyOtpDto extends SendOtpDto {
  @ApiProperty() @IsString() otp!: string;
}
export class ForgotPasswordDto {
  @ApiProperty() @IsString() identifier!: string;
  @ApiProperty() @IsString() @MinLength(1) role!: string;
}
export class ResetPasswordDto extends ForgotPasswordDto {
  @ApiProperty() @IsString() otp!: string;
  @ApiProperty() @IsString() @MinLength(6) newPassword!: string;
}

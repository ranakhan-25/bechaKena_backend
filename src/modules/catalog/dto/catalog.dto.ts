import { Type } from "class-transformer";
import {
  IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsNumber, IsOptional,
  IsString, IsUUID, MaxLength, Min, MinLength,
} from "class-validator";
import { PaginationQueryDto } from "../../../common/dto/pagination-query.dto";

export class PublicListQueryDto extends PaginationQueryDto {
  @IsOptional() @IsString() offer?: string;
  @IsOptional() @IsString() sort?: string;
  @IsOptional() @Type(() => Number) @IsNumber() minPrice?: number;
  @IsOptional() @Type(() => Number) @IsNumber() maxPrice?: number;
  @IsOptional() @IsString() stock?: string;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsString() location?: string;
  @IsOptional() @IsString() category?: string;
}

export class CreateProductDto {
  @IsString() @MinLength(2) @MaxLength(200) name!: string;
  @IsString() @MinLength(1) category!: string;
  @IsOptional() @IsString() description?: string;
  @Type(() => Number) @IsNumber() @Min(0) retailPrice!: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) wholesalePrice?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) stockQuantity?: number;
  /** JSON string: [{ size?, colour?, stockQuantity? }] */
  @IsOptional() @IsString() variants?: string;
  /** Optional product video URL (or multipart `video` upload). */
  @IsOptional() @IsString() @MaxLength(500) videoUrl?: string;
  /** Offer: price OR percent, with start/end window. */
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) offerPrice?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) offerPercent?: number;
  @IsOptional() @IsString() offerStartsAt?: string;
  @IsOptional() @IsString() offerEndsAt?: string;
  /** Admin create only: owner/business the product belongs to. */
  @IsOptional() @IsString() ownerId?: string;
  @IsOptional() @IsString() businessId?: string;
}

export class UpdateProductPriceDto {
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) retailPrice?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) wholesalePrice?: number;
}

export class CreateBusinessDto {
  @IsString() @MinLength(2) @MaxLength(200) businessName!: string;
  @IsString() @MinLength(1) businessCategory!: string;
  @IsString() @MinLength(2) ownerName!: string;
  @IsString() businessPhone!: string;
  /** Contact email shown to buyers (optional). */
  @IsOptional() @IsEmail() businessEmail?: string;
  @IsOptional() @Type(() => Number) @IsNumber() latitude?: number;
  @IsOptional() @Type(() => Number) @IsNumber() longitude?: number;
  @IsString() @MinLength(2) businessLocation!: string;
  /** Admin create only: ব্যবসায়ী account the business belongs to. */
  @IsOptional() @IsString() ownerId?: string;
}

export class CreateMarketDto {
  @IsString() @MinLength(2) @MaxLength(200) name!: string;
  @IsString() @MinLength(2) location!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() contactPhone?: string;
  /** Optional market video URL (or multipart `video` upload). */
  @IsOptional() @IsString() @MaxLength(500) videoUrl?: string;
}

export class ContactDto {
  @IsString() @MinLength(2) name!: string;
  @IsEmail() email!: string;
  @IsOptional() @IsString() phone?: string;
  @IsIn(["ORDER", "BUSINESS_ACCOUNT", "EMPLOYEE", "PAYMENT", "LEDGER", "OTHER"]) topic!: string;
  @IsOptional() @IsString() orderNumber?: string;
  @IsString() @MinLength(2) message!: string;
  @IsOptional() @IsIn(["bn", "en"]) locale?: "bn" | "en";
  /** Optional related user (against/for) when the flow knows it;
   *  admin can also assign later. No public user list is exposed. */
  @IsOptional() @IsUUID() relatedUserId?: string;
  @IsOptional() @IsIn(["against", "for"]) relation?: "against" | "for";
}

export class AssignBusinessesDto {
  @IsArray() @IsString({ each: true }) businessIds!: string[];
}

export class ManagedStatusDto {
  @IsIn(["active", "approved", "pending", "suspended", "rejected"]) status!: string;
}

export class UpdateManagedDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsString() location?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) retailPrice?: number;
  @IsOptional() @IsIn(["active", "approved", "pending", "suspended", "rejected", "deleted"]) status?: string;
  @IsOptional() @IsString() category?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) wholesalePrice?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) stockQuantity?: number;
  @IsOptional() @IsString() contactPhone?: string;
  @IsOptional() @IsString() @MaxLength(500) videoUrl?: string;
}

export class BooleanStringDto {
  @IsOptional() @IsBoolean() isActive?: boolean;
}

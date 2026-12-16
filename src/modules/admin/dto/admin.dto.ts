import { Type } from "class-transformer";
import {
  IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsNumber, IsOptional, IsString,
  Matches, MaxLength, Min, MinLength, ValidateNested,
} from "class-validator";

const KEY = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/;
const PERMISSION_KEY = /^[a-z][a-z0-9_-]*\.[a-z][a-z0-9_-]*$/;

export class AdminListUsersQueryDto {
  @IsOptional() @IsString() role?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() search?: string;
}

/** Multipart: permissions/menus arrive as JSON strings. */
export class AdminCreateUserDto {
  @IsString() @MinLength(2) name!: string;
  @IsEmail() email!: string;
  @IsString() phone!: string;
  @IsString() @MinLength(6) password!: string;
  @IsString() @MinLength(1) role!: string;
  @IsOptional() @IsIn(["active", "pending"]) status?: string;
  @IsOptional() @IsString() permissions?: string;
  @IsOptional() @IsString() menus?: string;
  // ব্যবসার তথ্য (role=SHOPKEEPER)
  @IsOptional() @IsString() businessName?: string;
  @IsOptional() @IsString() businessCategory?: string;
  @IsOptional() @IsString() ownerName?: string;
  @IsOptional() @IsString() businessPhone?: string;
  @IsOptional() @IsString() businessLocation?: string;
  // Business link (role=EMPLOYEE, either one)
  @IsOptional() @IsEmail() businessEmail?: string;
}

export class AdminUpdateUserDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() role?: string;
  @IsOptional() @IsIn(["pending", "active", "rejected", "banned", "deleted"]) status?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) permissions?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) menus?: string[];
}

export class AdminAssignDto {
  @IsString() @MinLength(1) role!: string;
  /** Null clears the per-user override — role defaults apply. */
  @IsOptional() @IsArray() @IsString({ each: true }) permissions!: string[] | null;
  @IsOptional() @IsArray() @IsString({ each: true }) menus!: string[] | null;
}

export class AdminRoleDto {
  @IsString() @Matches(KEY, { message: "রোলের key ইংরেজি অক্ষর/সংখ্যা/-/_ হতে হবে" }) @MaxLength(64) key!: string;
  @IsString() @MinLength(1) nameBn!: string;
  @IsString() @MinLength(1) nameEn!: string;
  @IsOptional() @IsString() description?: string;
  @IsArray() @IsString({ each: true }) permissions!: string[];
  @IsArray() @IsString({ each: true }) menus!: string[];
}

export class AdminUpdateRoleDto {
  @IsOptional() @IsString() key?: string;
  @IsOptional() @IsString() @MinLength(1) nameBn?: string;
  @IsOptional() @IsString() @MinLength(1) nameEn?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) permissions?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) menus?: string[];
}

export class AdminPermissionDto {
  @IsString() @Matches(PERMISSION_KEY, { message: "পারমিশনের key module.action আকারে হতে হবে" }) @MaxLength(100) key!: string;
  @IsString() @MinLength(1) nameBn!: string;
  @IsString() @MinLength(1) nameEn!: string;
  @IsString() @MinLength(1) module!: string;
  @IsOptional() @IsString() description?: string;
}

export class AdminUpdatePermissionDto {
  @IsOptional() @IsString() key?: string;
  @IsOptional() @IsString() @MinLength(1) nameBn?: string;
  @IsOptional() @IsString() @MinLength(1) nameEn?: string;
  @IsOptional() @IsString() @MinLength(1) module?: string;
  @IsOptional() @IsString() description?: string;
}

const MENU_ROUTE = /^(\/.*)?$/;

export class AdminSidebarMenuDto {
  @IsString() @Matches(KEY, { message: "মেনুর key ইংরেজি অক্ষর/সংখ্যা/-/_ হতে হবে" }) @MaxLength(64) key!: string;
  @IsString() @MinLength(1) labelBn!: string;
  @IsString() @MinLength(1) labelEn!: string;
  @IsString() @MinLength(1) icon!: string;
  /** Empty/missing route = parent group header (nested menu). */
  @IsOptional() @IsString() @Matches(MENU_ROUTE, { message: "মেনুর route / দিয়ে শুরু হতে হবে অথবা খালি (গ্রুপ) হতে হবে" }) route?: string;
  @Type(() => Number) @IsInt() @Min(0) order!: number;
  @IsBoolean() isActive!: boolean;
  @IsOptional() @IsString() parentKey?: string | null;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(64) targetModule?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(64) visibility?: string;
}

export class AdminUpdateSidebarMenuDto {
  @IsOptional() @IsString() key?: string;
  @IsOptional() @IsString() @MinLength(1) labelBn?: string;
  @IsOptional() @IsString() @MinLength(1) labelEn?: string;
  @IsOptional() @IsString() @MinLength(1) icon?: string;
  /** Route "" turns the menu into a group header. */
  @IsOptional() @IsString() @Matches(MENU_ROUTE, { message: "মেনুর route / দিয়ে শুরু হতে হবে অথবা খালি (গ্রুপ) হতে হবে" }) route?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) order?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsString() parentKey?: string | null;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(64) targetModule?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(64) visibility?: string;
}

export class AdminSidebarMenuReorderItemDto {
  @IsString() @MinLength(1) key!: string;
  @IsOptional() @IsString() parentKey?: string | null;
  @Type(() => Number) @IsInt() @Min(0) order!: number;
}

export class AdminSidebarMenuReorderDto {
  @IsArray() @ValidateNested({ each: true })
  @Type(() => AdminSidebarMenuReorderItemDto)
  items!: AdminSidebarMenuReorderItemDto[];
}

export class AdminSubscriptionPlanDto {
  @IsString() @MinLength(1) @MaxLength(255) nameBn!: string;
  @IsString() @MinLength(1) @MaxLength(255) nameEn!: string;
  @IsOptional() @IsString() descriptionBn?: string | null;
  @IsOptional() @IsString() descriptionEn?: string | null;
  @Type(() => Number) @IsNumber() @Min(0) priceBdt!: number;
  @Type(() => Number) @IsInt() @Min(1) durationValue!: number;
  @IsIn(["days", "months", "years"]) durationUnit!: string;
  @IsOptional() @IsArray() @IsString({ each: true }) featuresBn?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) featuresEn?: string[];
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsBoolean() isHighlighted?: boolean;
  @IsOptional() @IsBoolean() showOnPackagesPage?: boolean;
  @IsOptional() @IsBoolean() showOnLanding?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) order?: number;
}

export class AdminUpdateSubscriptionPlanDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(255) nameBn?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(255) nameEn?: string;
  @IsOptional() @IsString() descriptionBn?: string | null;
  @IsOptional() @IsString() descriptionEn?: string | null;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) priceBdt?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) durationValue?: number;
  @IsOptional() @IsIn(["days", "months", "years"]) durationUnit?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) featuresBn?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) featuresEn?: string[];
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsBoolean() isHighlighted?: boolean;
  @IsOptional() @IsBoolean() showOnPackagesPage?: boolean;
  @IsOptional() @IsBoolean() showOnLanding?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) order?: number;
}

export class AdminSubscriptionPlanStatusDto {
  @IsBoolean() isActive!: boolean;
}

/** Multipart: order/isActive arrive as strings. */
export class AdminCategoryDto {
  @IsString() @Matches(KEY, { message: "ক্যাটাগরির key ইংরেজি অক্ষর/সংখ্যা/-/_ হতে হবে" }) @MaxLength(64) key!: string;
  @IsString() @MinLength(1) nameBn!: string;
  @IsString() @MinLength(1) nameEn!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() parentKey?: string;
  @IsOptional() @IsString() icon?: string;
  @IsOptional() @IsString() order?: string;
  @IsOptional() @IsString() isActive?: string;
}

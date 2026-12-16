import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, MaxLength, Min, ValidateNested } from "class-validator";

export class SaleItemDto {
  @IsUUID() productId!: string;
  @IsInt() @Min(1) quantity!: number;
  @IsOptional() @IsNumber() @Min(0) unitPrice?: number;
}

export class CreateSaleDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50)
  @ValidateNested({ each: true }) @Type(() => SaleItemDto)
  items!: SaleItemDto[];
  @IsOptional() @IsString() @MaxLength(120) buyerName?: string;
  @IsOptional() @IsString() @MaxLength(20) buyerPhone?: string;
  @IsIn(["cash", "bkash", "nagad", "baki"]) paymentMethod!: "cash" | "bkash" | "nagad" | "baki";
}

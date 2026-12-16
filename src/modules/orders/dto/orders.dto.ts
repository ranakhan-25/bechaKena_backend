import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from "class-validator";

export class CreateOrderDto {
  @IsUUID() productId!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) quantity!: number;
  @IsOptional() @IsString() @MaxLength(100) variantSize?: string;
  @IsOptional() @IsString() @MaxLength(100) variantColour?: string;
  @IsIn(["delivery", "pickup"]) fulfilment!: "delivery" | "pickup";
  @IsOptional() @IsString() @MaxLength(300) deliveryLocation?: string;
  @IsString() phone!: string;
  /** Manual bKash/Nagad TrxID, or SSLCommerz online payment. */
  @IsIn(["bkash", "nagad", "sslcommerz"]) paymentMethod!: "bkash" | "nagad" | "sslcommerz";
  @IsOptional() @IsString() @MaxLength(30) paymentSenderNumber?: string;
  @IsOptional() @IsString() @MinLength(4) @MaxLength(40) paymentTrxId?: string;
}

export class PaymentNumbersDto {
  @IsOptional() @IsString() @MaxLength(30) bkashNumber?: string;
  @IsOptional() @IsString() @MaxLength(30) nagadNumber?: string;
}

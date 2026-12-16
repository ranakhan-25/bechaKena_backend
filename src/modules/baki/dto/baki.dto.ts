import { IsIn, IsNumber, IsOptional, IsString, MaxLength, Min } from "class-validator";

export class CreateBakiCustomerDto {
  @IsString() @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @IsOptional() @IsString() @MaxLength(200) location?: string;
}

export class UpdateBakiCustomerDto {
  @IsOptional() @IsString() @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @IsOptional() @IsString() @MaxLength(200) location?: string;
}

export class CreateBakiEntryDto {
  @IsIn(["due", "payment", "correction"]) type!: "due" | "payment" | "correction";
  @IsNumber() @Min(0) amount!: number;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
}

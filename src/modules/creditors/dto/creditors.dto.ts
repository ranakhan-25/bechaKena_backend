import { IsIn, IsNumber, IsOptional, IsString, MaxLength, Min } from "class-validator";

export class CreateCreditorDto {
  @IsString() @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @IsOptional() @IsString() @MaxLength(200) location?: string;
  @IsString() @MaxLength(200) reason!: string;
  @IsNumber() @Min(0) amount!: number;
  @IsOptional() @IsString() @MaxLength(10) dueDate?: string;
  @IsOptional() @IsString() @MaxLength(10) settlementDate?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
}

export class CreateCreditorEntryDto {
  @IsIn(["due", "payment", "correction"]) type!: "due" | "payment" | "correction";
  @IsNumber() @Min(0) amount!: number;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
}

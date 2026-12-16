import { IsIn, IsNumber, IsOptional, IsString, IsUUID, MaxLength, Min } from "class-validator";

export const EXPENSE_CATEGORIES = [
  "product_purchase", "rent", "salary", "transport", "electricity", "other",
] as const;

export class CreateExpenseDto {
  @IsIn(EXPENSE_CATEGORIES as unknown as string[]) category!: string;
  @IsNumber() @Min(0) amount!: number;
  @IsString() @MaxLength(10) expenseDate!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsUUID() productId?: string;
  @IsIn(["cash", "bkash", "nagad", "baki"]) paymentMethod!: string;
}

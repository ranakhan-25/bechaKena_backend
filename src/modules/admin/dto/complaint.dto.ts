import { IsArray, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from "class-validator";

/** Admin assigns the user a complaint is against / in favour of. */
export class AssignComplaintUserDto {
  @IsOptional() @IsUUID() relatedUserId?: string | null;
  @IsOptional() @IsIn(["against", "for"]) relation?: "against" | "for" | null;
}

export class ComplaintStatusDto {
  @IsIn(["new", "read", "resolved"]) status!: string;
}

/** Admin sends a message about a complaint (in-site/email/SMS). */
export class ComplaintMessageDto {
  @IsUUID() recipientUserId!: string;
  @IsArray() @IsIn(["in_site", "email", "sms"], { each: true }) channels!: string[];
  @IsOptional() @IsString() subject?: string;
  @IsString() @MinLength(2) body!: string;
}

export class SendNotificationDto {
  @IsString() @MinLength(1) @MaxLength(160) title!: string;
  @IsString() @MinLength(1) @MaxLength(2000) body!: string;
  @IsOptional() @IsString() @MaxLength(300) href?: string;
}

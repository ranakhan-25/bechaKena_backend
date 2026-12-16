import {
  BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query,
  UploadedFile, UseInterceptors,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { IsOptional, IsString, IsUUID, MaxLength } from "class-validator";
import { unlink } from "fs/promises";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import {
  CHAT_ATTACHMENT_MAX, CHAT_ATTACHMENT_TYPES, chatAttachmentUrl, chatUploadOptions,
} from "../../common/utils/upload";
import type { Env } from "../../config/env.schema";
import { MessagingGateway } from "./messaging.gateway";
import { MessagingService } from "./messaging.service";

class OpenConversationDto {
  @IsUUID() productId!: string;
}
class SendMessageDto {
  @IsString() @MaxLength(2000) body!: string;
}
class EditMessageDto {
  @IsString() @MaxLength(2000) body!: string;
}
class AttachmentDto {
  @IsOptional() @IsString() @MaxLength(2000) body?: string;
  @IsOptional() @IsString() durationSeconds?: string;
}

@ApiTags("messages") @ApiCookieAuth()
@Controller("messages")
export class MessagingController {
  constructor(
    private readonly messaging: MessagingService,
    private readonly gateway: MessagingGateway,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Post("conversations")
  @ApiOperation({ summary: "Open (or create) buyer↔business thread for a product" })
  open(@CurrentUser() user: AuthenticatedUser, @Body() dto: OpenConversationDto) {
    return this.messaging.openForProduct(user, dto.productId);
  }

  @Get("conversations")
  @ApiOperation({ summary: "Inbox: own conversations only, unread counts" })
  inbox(
    @CurrentUser() user: AuthenticatedUser,
    @Query("page") page?: string, @Query("perPage") perPage?: string,
    @Query("search") search?: string,
  ) {
    return this.messaging.inbox(user, {
      page: Number(page) || undefined, perPage: Number(perPage) || undefined, search,
    });
  }

  @Get("unread-count")
  unread(@CurrentUser() user: AuthenticatedUser) {
    return this.messaging.unreadCount(user);
  }

  @Get("conversations/:id")
  @ApiOperation({ summary: "Message history (pagination) + mark read" })
  history(
    @CurrentUser() user: AuthenticatedUser, @Param("id") id: string,
    @Query("page") page?: string, @Query("perPage") perPage?: string,
  ) {
    return this.messaging.history(user, id, {
      page: Number(page) || undefined, perPage: Number(perPage) || undefined,
    });
  }

  @Post("conversations/:id/messages")
  async send(
    @CurrentUser() user: AuthenticatedUser, @Param("id") id: string,
    @Body() dto: SendMessageDto,
  ) {
    const result = await this.messaging.send(user, id, dto.body);
    this.gateway.emitMessage(result);
    return result;
  }

  /** Image / video / voice attachment (one system, 2026-12-16). */
  @Post("conversations/:id/attachments")
  @UseInterceptors(FileInterceptor("file", chatUploadOptions))
  async attachment(
    @CurrentUser() user: AuthenticatedUser, @Param("id") id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: AttachmentDto,
  ) {
    if (!file) throw new BadRequestException("ছবি, ভিডিও বা ভয়েস ফাইল দিন");
    const type = CHAT_ATTACHMENT_TYPES[file.mimetype];
    if (!type || file.size > CHAT_ATTACHMENT_MAX[type]) {
      await unlink(file.path).catch(() => undefined);
      throw new BadRequestException(
        type === "image" ? "ছবি সর্বোচ্চ 5MB হতে পারবে"
        : type === "audio" ? "ভয়েস সর্বোচ্চ 10MB হতে পারবে"
        : "ভিডিও সর্বোচ্চ 50MB হতে পারবে",
      );
    }
    const duration = Number(dto.durationSeconds);
    try {
      const result = await this.messaging.send(user, id, dto.body ?? "", {
        url: chatAttachmentUrl(this.config, file), type,
        name: file.originalname, size: file.size,
        durationSeconds: Number.isFinite(duration) && duration > 0
          ? Math.round(duration) : null,
      });
      this.gateway.emitMessage(result);
      return result;
    } catch (error) {
      await unlink(file.path).catch(() => undefined);
      throw error;
    }
  }

  /** Edit own message only — realtime update to the other side. */
  @Patch("conversations/:id/messages/:messageId")
  async edit(
    @CurrentUser() user: AuthenticatedUser, @Param("id") id: string,
    @Param("messageId") messageId: string, @Body() dto: EditMessageDto,
  ) {
    const result = await this.messaging.edit(user, id, messageId, dto.body);
    this.gateway.emitEdited(result);
    return result;
  }

  /** Delete own message only — realtime removal both sides. */
  @Delete("conversations/:id/messages/:messageId")
  async remove(
    @CurrentUser() user: AuthenticatedUser, @Param("id") id: string,
    @Param("messageId") messageId: string,
  ) {
    const result = await this.messaging.remove(user, id, messageId);
    this.gateway.emitDeleted(result);
    return result;
  }

  @Post("conversations/:id/read")
  read(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.messaging.markRead(user, id);
  }
}

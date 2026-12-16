import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { IsString, IsUUID, MaxLength } from "class-validator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { MessagingService } from "./messaging.service";

class OpenConversationDto {
  @IsUUID() productId!: string;
}
class SendMessageDto {
  @IsString() @MaxLength(2000) body!: string;
}

@ApiTags("messages") @ApiCookieAuth()
@Controller("messages")
export class MessagingController {
  constructor(private readonly messaging: MessagingService) {}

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
  send(
    @CurrentUser() user: AuthenticatedUser, @Param("id") id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.messaging.send(user, id, dto.body);
  }

  @Post("conversations/:id/read")
  read(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.messaging.markRead(user, id);
  }
}

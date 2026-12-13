import { Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { InjectModel } from "@nestjs/sequelize";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { Notification } from "../../database/models/notification.model";

/** Shape matches frontend src/types/notifications.ts exactly. */
@ApiTags("notifications") @ApiCookieAuth()
@Controller("notifications")
export class NotificationsController {
  constructor(@InjectModel(Notification) private readonly notifications: typeof Notification) {}

  private async unreadCount(userId: string): Promise<number> {
    return this.notifications.count({ where: { userId, isRead: false } });
  }

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser) {
    const items = await this.notifications.findAll({ where: { userId: user.id }, order: [["createdAt", "DESC"]], limit: 100 });
    return {
      items: items.map((n) => ({
        id: n.id, title: n.title, message: n.body ?? "", href: n.href ?? undefined,
        isRead: n.isRead, createdAt: (n.get("createdAt") as Date).toISOString(),
      })),
      unreadCount: await this.unreadCount(user.id),
    };
  }

  @Post("read-all")
  async markAllRead(@CurrentUser() user: AuthenticatedUser) {
    await this.notifications.update({ isRead: true }, { where: { userId: user.id, isRead: false } });
    return { unreadCount: 0 };
  }

  @Patch(":id/read")
  async markRead(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    await this.notifications.update({ isRead: true }, { where: { id, userId: user.id } });
    return { unreadCount: await this.unreadCount(user.id) };
  }
}

import { Controller, Delete, Get, NotFoundException, Param, Patch, Post } from "@nestjs/common";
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
        id: n.id, type: n.type, title: n.title, message: n.body ?? "", href: n.href ?? undefined,
        isRead: n.isRead, metadata: n.metadata ?? undefined,
        createdAt: (n.get("createdAt") as Date).toISOString(),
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
    // Personal notifications (user rule, 2026-12-14): own rows
    // only — another account's notification is a 404, never read.
    const row = await this.notifications.findOne({ where: { id, userId: user.id } });
    if (!row) throw new NotFoundException("নোটিফিকেশনটি পাওয়া যায়নি");
    await row.update({ isRead: true });
    return { unreadCount: await this.unreadCount(user.id) };
  }

  /** Delete ALL own notifications (soft delete, own rows only). */
  @Delete()
  async removeAll(@CurrentUser() user: AuthenticatedUser) {
    await this.notifications.destroy({ where: { userId: user.id } });
    return { unreadCount: 0 };
  }

  @Delete(":id")
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const row = await this.notifications.findOne({ where: { id, userId: user.id } });
    if (!row) throw new NotFoundException("নোটিফিকেশনটি পাওয়া যায়নি");
    await row.destroy();
    return { unreadCount: await this.unreadCount(user.id) };
  }
}

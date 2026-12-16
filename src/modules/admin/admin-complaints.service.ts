import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { AdminMessageLog } from "../../database/models/admin-message-log.model";
import { ContactMessage } from "../../database/models/contact-message.model";
import { User } from "../../database/models/user.model";
import { AccessService } from "../access/access.service";
import { OtpDeliveryService } from "../auth/otp-delivery.service";
import type {
  AssignComplaintUserDto, ComplaintMessageDto, ComplaintStatusDto, SendNotificationDto,
} from "./dto/complaint.dto";

/**
 * Admin অভিযোগ ও বিরোধ (user rules, 2026-12-14): contact-form
 * submissions are the complaint source (no separate complaint
 * entity exists). Admin sees complainant + related user (against /
 * in favour), assigns the related user, and messages that user
 * in-site (real notification, recipient-only), by email (MAIL_*
 * env) or SMS (SMS_* env) — not-configured channels are logged
 * and reported honestly, never faked as sent. Admin-only routes
 * (controller role + complaint.view/resolve permissions).
 */
@Injectable()
export class AdminComplaintsService {
  constructor(
    @InjectModel(ContactMessage) private readonly complaints: typeof ContactMessage,
    @InjectModel(AdminMessageLog) private readonly logs: typeof AdminMessageLog,
    @InjectModel(User) private readonly users: typeof User,
    private readonly access: AccessService,
    private readonly delivery: OtpDeliveryService,
  ) {}

  private userShape(user: User | null | undefined) {
    if (!user) return null;
    return {
      id: user.id, name: user.name, role: user.role,
      email: user.email, phone: user.phone, imageUrl: user.imageUrl ?? null,
    };
  }

  /**
   * Admin → any user notification (2026-12-14): same mechanism as
   * the complaint in-site message, recipient = that exact role
   * account only. Banned/deleted recipients blocked honestly.
   */
  async sendNotification(admin: AuthenticatedUser, userId: string, dto: SendNotificationDto) {
    const user = await this.users.findByPk(userId, { paranoid: false });
    if (!user || user.deletedAt) throw new NotFoundException("ব্যবহারকারী পাওয়া যায়নি");
    if (user.status === "banned")
      throw new BadRequestException("এই ব্যবহারকারী ব্যান করা আছে, নোটিফিকেশন পাঠানো যাবে না");
    const href = dto.href?.startsWith("/") ? dto.href : "/notifications";
    await this.access.notify(user.id, "admin_message", dto.title.trim(), dto.body.trim(), href,
      { senderAdminId: admin.id });
    await this.logs.create({
      complaintId: null, recipientUserId: user.id, senderAdminId: admin.id,
      channel: "in_site", subject: dto.title.trim(), body: dto.body.trim(),
      status: "sent", error: null,
    } as never);
    await this.access.audit(admin, "notification.send", "user", user.id, null,
      { title: dto.title.trim() });
    return { sent: true, recipient: this.userShape(user) };
  }

  private async shape(row: ContactMessage, withLogs = false) {
    const [complainant, related] = await Promise.all([
      row.complainantUserId ? this.users.findByPk(row.complainantUserId, { paranoid: false }) : null,
      row.relatedUserId ? this.users.findByPk(row.relatedUserId, { paranoid: false }) : null,
    ]);
    const logs = withLogs
      ? await this.logs.findAll({ where: { complaintId: row.id }, order: [["createdAt", "DESC"]] })
      : [];
    return {
      id: row.id, name: row.name, email: row.email, phone: row.phone,
      topic: row.topic, orderNumber: row.orderNumber, message: row.message,
      locale: row.locale, status: row.status ?? "new", relation: row.relation ?? null,
      complainant: this.userShape(complainant),
      relatedUser: this.userShape(related),
      createdAt: new Date(row.get("createdAt") as Date).toISOString(),
      updatedAt: new Date(row.get("updatedAt") as Date).toISOString(),
      messageLogs: logs.map((log) => ({
        id: log.id, recipientUserId: log.recipientUserId, channel: log.channel,
        subject: log.subject, body: log.body, status: log.status, error: log.error,
        createdAt: new Date(log.get("createdAt") as Date).toISOString(),
      })),
    };
  }

  async list() {
    const rows = await this.complaints.findAll({ order: [["createdAt", "DESC"]], limit: 200 });
    return { items: await Promise.all(rows.map((row) => this.shape(row))) };
  }

  private async find(id: string): Promise<ContactMessage> {
    const row = await this.complaints.findByPk(id);
    if (!row) throw new NotFoundException("অভিযোগটি পাওয়া যায়নি");
    return row;
  }

  async get(id: string) {
    return this.shape(await this.find(id), true);
  }

  async assignRelated(admin: AuthenticatedUser, id: string, dto: AssignComplaintUserDto) {
    const row = await this.find(id);
    if (dto.relatedUserId) {
      const user = await this.users.findByPk(dto.relatedUserId);
      if (!user) throw new BadRequestException("এই ব্যবহারকারী পাওয়া যায়নি");
    }
    const before = { relatedUserId: row.relatedUserId, relation: row.relation };
    await row.update({
      relatedUserId: dto.relatedUserId ?? null,
      relation: dto.relatedUserId ? dto.relation ?? "against" : null,
    } as never);
    await this.access.audit(admin, "complaint.assign_user", "contact_message", row.id, before, {
      relatedUserId: row.relatedUserId, relation: row.relation,
    });
    return this.shape(row, true);
  }

  async setStatus(admin: AuthenticatedUser, id: string, dto: ComplaintStatusDto) {
    const row = await this.find(id);
    const before = { status: row.status };
    await row.update({ status: dto.status } as never);
    await this.access.audit(admin, "complaint.status", "contact_message", row.id, before, {
      status: row.status,
    });
    return this.shape(row, true);
  }

  /**
   * Message the related user (or complainant) about this
   * complaint. Every channel attempt is logged; email/SMS without
   * env config returns not_configured, never a fake success.
   */
  async messageUser(admin: AuthenticatedUser, id: string, dto: ComplaintMessageDto) {
    const row = await this.find(id);
    const recipient = await this.users.findByPk(dto.recipientUserId);
    if (!recipient) throw new BadRequestException("এই ব্যবহারকারী পাওয়া যায়নি");
    const channels = [...new Set(dto.channels)];
    if (!channels.length) throw new BadRequestException("কোন মাধ্যমে পাঠাবেন বেছে নিন");
    const subject = dto.subject?.trim() || "বেচাকেনা অ্যাডমিনের বার্তা";
    const results: { channel: string; status: string; error: string | null }[] = [];

    for (const channel of channels) {
      let status = "sent";
      let error: string | null = null;
      if (channel === "in_site") {
        await this.access.notify(
          recipient.id, "admin_message", subject, dto.body.trim(),
          "/notifications", { complaintId: row.id, senderAdminId: admin.id },
        );
      } else {
        const target = channel === "email" ? recipient.email : recipient.phone;
        const result = await this.delivery.sendMessage(
          target, channel === "email" ? "email" : "phone", subject, dto.body.trim(),
        );
        status = result.status;
        error = result.error;
      }
      await this.logs.create({
        complaintId: row.id, recipientUserId: recipient.id, senderAdminId: admin.id,
        channel, subject: channel === "email" ? subject : null,
        body: dto.body.trim(), status, error,
      } as never);
      results.push({ channel, status, error });
    }
    await this.access.audit(admin, "complaint.message", "contact_message", row.id, null, {
      recipientUserId: recipient.id, channels, results,
    });
    return { results, complaint: await this.shape(row, true) };
  }
}

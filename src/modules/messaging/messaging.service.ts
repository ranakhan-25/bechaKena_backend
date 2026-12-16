import {
  BadRequestException, ForbiddenException, Injectable, NotFoundException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { Op } from "sequelize";
import { Role } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { Business } from "../../database/models/business.model";
import { Conversation } from "../../database/models/conversation.model";
import { Message } from "../../database/models/message.model";
import { Product } from "../../database/models/product.model";
import { User } from "../../database/models/user.model";
import { AccessService } from "../access/access.service";

/**
 * Buyer↔seller product messaging (user rule, 2026-12-16).
 * Conversation = one customer + one business + one product.
 * Privacy server-side: only the two sides can read/write; the
 * business side is the owner, or an employee of that shop with
 * the message.reply permission tick. Creditors are never messaged
 * here (separate rule, unchanged).
 */
@Injectable()
export class MessagingService {
  constructor(
    private readonly access: AccessService,
    @InjectModel(Conversation) private readonly conversations: typeof Conversation,
    @InjectModel(Message) private readonly messages: typeof Message,
    @InjectModel(Product) private readonly products: typeof Product,
    @InjectModel(Business) private readonly businesses: typeof Business,
    @InjectModel(User) private readonly users: typeof User,
  ) {}

  /** Which side is this user on this thread? null = no access. */
  sideOf(user: AuthenticatedUser, conv: Conversation): "CUSTOMER" | "BUSINESS" | null {
    if (user.id === conv.customerId) return "CUSTOMER";
    if (user.role === Role.ADMIN) return "BUSINESS";
    if (conv.sellerId && user.id === conv.sellerId) return "BUSINESS";
    if (user.role === Role.EMPLOYEE && user.sellerId &&
        user.sellerId === conv.sellerId &&
        (user.permissions ?? []).includes("message.reply"))
      return "BUSINESS";
    return null;
  }

  async openForProduct(user: AuthenticatedUser, productId: string) {
    if (user.role !== Role.CUSTOMER)
      throw new ForbiddenException("ক্রেতা হিসেবে লগইন করে বিক্রেতাকে মেসেজ করুন");
    const product = await this.products.findOne({ where: { id: productId, status: "active" } });
    if (!product || !product.businessId)
      throw new NotFoundException("পণ্য পাওয়া যায়নি");
    const business = await this.businesses.findByPk(product.businessId);
    if (!business || business.status !== "approved")
      throw new NotFoundException("ব্যবসা পাওয়া যায়নি");
    if (business.ownerId === user.id)
      throw new BadRequestException("নিজের ব্যবসায় নিজে মেসেজ করা যাবে না");
    const [conv] = await this.conversations.findOrCreate({
      where: { customerId: user.id, businessId: business.id, productId: product.id },
      defaults: {
        customerId: user.id, businessId: business.id, productId: product.id,
        sellerId: business.ownerId,
      } as never,
    });
    return this.shapeConversation(user, conv);
  }

  async inbox(user: AuthenticatedUser, q: { page?: number; perPage?: number; search?: string } = {}) {
    const where: Record<string, unknown> =
      user.role === Role.ADMIN ? {}
      : user.role === Role.CUSTOMER ? { customerId: user.id }
      : user.role === Role.EMPLOYEE
        ? ((user.permissions ?? []).includes("message.reply") && user.sellerId
            ? { sellerId: user.sellerId } : { id: "00000000-0000-0000-0000-000000000000" })
        : { sellerId: user.id };
    const perPage = [5, 10, 20, 50].includes(Number(q.perPage)) ? Number(q.perPage) : 10;
    const page = Math.max(1, Number(q.page) || 1);
    const { rows, count } = await this.conversations.findAndCountAll({
      where, order: [["lastMessageAt", "DESC"], ["createdAt", "DESC"]],
      limit: perPage, offset: (page - 1) * perPage,
    });
    let items = [];
    for (const conv of rows) items.push(await this.shapeConversation(user, conv));
    const needle = (q.search ?? "").trim().toLowerCase();
    if (needle)
      items = items.filter((i) =>
        [i.productName, i.businessName, i.customerName, i.lastMessage]
          .some((v) => (v ?? "").toLowerCase().includes(needle)));
    return { items, total: needle ? items.length : count, page, perPage,
      unreadTotal: items.reduce((sum, i) => sum + i.unreadCount, 0) };
  }

  async history(user: AuthenticatedUser, id: string, q: { page?: number; perPage?: number } = {}) {
    const conv = await this.requireAccess(user, id);
    const perPage = [10, 20, 50].includes(Number(q.perPage)) ? Number(q.perPage) : 20;
    const page = Math.max(1, Number(q.page) || 1);
    const { rows, count } = await this.messages.findAndCountAll({
      where: { conversationId: id },
      order: [["createdAt", "DESC"]],
      limit: perPage, offset: (page - 1) * perPage,
    });
    await this.markRead(user, conv);
    const senderIds = [...new Set(rows.map((m) => m.senderId))];
    const senders = await this.users.findAll({ where: { id: senderIds } });
    const byId = new Map(senders.map((u) => [u.id, u]));
    return {
      conversation: await this.shapeConversation(user, conv),
      items: rows.reverse().map((m) => this.shapeMessage(m, byId.get(m.senderId))),
      total: count, page, perPage,
    };
  }

  async send(
    user: AuthenticatedUser, id: string, body: string,
    attachment?: {
      url: string; type: "image" | "video" | "audio";
      name?: string | null; size?: number | null; durationSeconds?: number | null;
    },
  ) {
    const conv = await this.requireAccess(user, id);
    const side = this.sideOf(user, conv)!;
    const text = (body ?? "").trim();
    if (!text && !attachment) throw new BadRequestException("মেসেজ লিখুন");
    if (text.length > 2000) throw new BadRequestException("মেসেজ সর্বোচ্চ ২০০০ অক্ষর");
    const message = await this.messages.create({
      conversationId: id, senderId: user.id, senderSide: side, body: text,
      attachmentUrl: attachment?.url ?? null,
      attachmentType: attachment?.type ?? null,
      attachmentName: attachment?.name ?? null,
      attachmentSize: attachment?.size ?? null,
      durationSeconds: attachment?.durationSeconds ?? null,
    } as never);
    await conv.update({ lastMessageAt: new Date() } as never);
    const recipientId = side === "CUSTOMER" ? conv.sellerId : conv.customerId;
    const sender = await this.users.findByPk(user.id);
    const preview = text || (attachment?.type === "image" ? "📷 ছবি"
      : attachment?.type === "video" ? "🎬 ভিডিও" : "🎤 ভয়েস মেসেজ");
    if (recipientId)
      await this.access.notify(recipientId, "message_new", "নতুন মেসেজ এসেছে",
        `${sender?.name ?? ""}: ${preview.slice(0, 80)}`,
        `/messages/${conv.id}`, { conversationId: conv.id });
    return { message: this.shapeMessage(message, sender ?? undefined), conversationId: id, recipientId };
  }

  /** Edit own message only (user rule, 2026-12-16) — server-side. */
  async edit(user: AuthenticatedUser, id: string, messageId: string, body: string) {
    const conv = await this.requireAccess(user, id);
    const side = this.sideOf(user, conv)!;
    const message = await this.messages.findOne({
      where: { id: messageId, conversationId: id },
    });
    if (!message) throw new NotFoundException("মেসেজ পাওয়া যায়নি");
    if (message.senderId !== user.id)
      throw new ForbiddenException("শুধু নিজের পাঠানো মেসেজ সম্পাদনা করা যাবে");
    const text = (body ?? "").trim();
    if (!text && !message.attachmentUrl) throw new BadRequestException("মেসেজ লিখুন");
    if (text.length > 2000) throw new BadRequestException("মেসেজ সর্বোচ্চ ২০০০ অক্ষর");
    await message.update({ body: text, editedAt: new Date() } as never);
    const recipientId = side === "CUSTOMER" ? conv.sellerId : conv.customerId;
    const sender = await this.users.findByPk(user.id);
    return { message: this.shapeMessage(message, sender ?? undefined), conversationId: id, recipientId };
  }

  /** Delete own message only (user rule, 2026-12-16) — soft
   *  delete, server-side; other side gets realtime removal. */
  async remove(user: AuthenticatedUser, id: string, messageId: string) {
    const conv = await this.requireAccess(user, id);
    const side = this.sideOf(user, conv)!;
    const message = await this.messages.findOne({
      where: { id: messageId, conversationId: id },
    });
    if (!message) throw new NotFoundException("মেসেজ পাওয়া যায়নি");
    if (message.senderId !== user.id)
      throw new ForbiddenException("শুধু নিজের পাঠানো মেসেজ মুছে ফেলা যাবে");
    await message.destroy();
    const recipientId = side === "CUSTOMER" ? conv.sellerId : conv.customerId;
    return { messageId, conversationId: id, recipientId };
  }

  async markRead(user: AuthenticatedUser, convOrId: Conversation | string) {
    const conv = typeof convOrId === "string"
      ? await this.requireAccess(user, convOrId) : convOrId;
    const side = this.sideOf(user, conv);
    if (!side) return { read: 0 };
    const [read] = await this.messages.update(
      { readAt: new Date() } as never,
      { where: { conversationId: conv.id, senderSide: { [Op.ne]: side }, readAt: null } },
    );
    return { read, conversationId: conv.id, side };
  }

  async unreadCount(user: AuthenticatedUser) {
    const inbox = await this.inbox(user, { perPage: 50 });
    return { unread: inbox.unreadTotal };
  }

  private async requireAccess(user: AuthenticatedUser, id: string) {
    const conv = await this.conversations.findByPk(id);
    if (!conv || !this.sideOf(user, conv))
      throw new NotFoundException("কথোপকথন পাওয়া যায়নি");
    return conv;
  }

  shapeMessage(m: Message, sender?: User) {
    return {
      id: m.id, conversationId: m.conversationId, senderId: m.senderId,
      senderSide: m.senderSide, body: m.body,
      senderName: sender?.name ?? null,
      senderImage: sender?.imageUrl ?? null,
      attachmentUrl: m.attachmentUrl ?? null,
      attachmentType: m.attachmentType ?? null,
      attachmentName: m.attachmentName ?? null,
      attachmentSize: m.attachmentSize ?? null,
      durationSeconds: m.durationSeconds ?? null,
      editedAt: m.editedAt ? new Date(m.editedAt).toISOString() : null,
      readAt: m.readAt ? new Date(m.readAt).toISOString() : null,
      createdAt: new Date(m.createdAt).toISOString(),
    };
  }

  async shapeConversation(user: AuthenticatedUser, conv: Conversation) {
    const [product, business, customer, last] = await Promise.all([
      this.products.findByPk(conv.productId),
      this.businesses.findByPk(conv.businessId),
      this.users.findByPk(conv.customerId),
      this.messages.findOne({
        where: { conversationId: conv.id }, order: [["createdAt", "DESC"]],
      }),
    ]);
    const side = this.sideOf(user, conv);
    const unreadCount = side
      ? await this.messages.count({
          where: { conversationId: conv.id, senderSide: { [Op.ne]: side }, readAt: null },
        })
      : 0;
    return {
      id: conv.id, productId: conv.productId, businessId: conv.businessId,
      customerId: conv.customerId, sellerId: conv.sellerId,
      productName: product?.name ?? null,
      productImage: product?.images?.[0] ?? null,
      productPrice: product ? Number(product.retailPrice) : null,
      businessName: business?.name ?? null,
      customerName: customer?.name ?? null,
      customerImage: customer?.imageUrl ?? null,
      lastMessage: last
        ? last.body || (last.attachmentType === "image" ? "📷 ছবি"
            : last.attachmentType === "video" ? "🎬 ভিডিও"
            : last.attachmentType === "audio" ? "🎤 ভয়েস মেসেজ" : "")
        : null,
      lastMessageAt: conv.lastMessageAt
        ? new Date(conv.lastMessageAt).toISOString()
        : new Date(conv.createdAt).toISOString(),
      unreadCount,
    };
  }
}

import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import {
  ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit,
  SubscribeMessage, WebSocketGateway, WebSocketServer,
} from "@nestjs/websockets";
import { InjectModel } from "@nestjs/sequelize";
import type { Server, Socket } from "socket.io";
import type { Env } from "../../config/env.schema";
import { User } from "../../database/models/user.model";
import { AccessService } from "../access/access.service";
import { MessagingService } from "./messaging.service";

/**
 * Socket.IO chat gateway (user rule, 2026-12-16): cookie/JWT auth
 * on connect (same httpOnly access cookie as REST), rooms per
 * conversation + per user for inbox/unread/presence. Events:
 * message:new, typing, presence, message:read.
 */
@WebSocketGateway({
  namespace: "/chat",
  cors: { origin: true, credentials: true },
})
export class MessagingGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(MessagingGateway.name);
  private readonly online = new Map<string, Set<string>>();

  @WebSocketServer() server!: Server;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly jwt: JwtService,
    private readonly messaging: MessagingService,
    private readonly access: AccessService,
    @InjectModel(User) private readonly users: typeof User,
  ) {}

  /**
   * Authenticate in middleware, BEFORE the connection completes.
   * Doing it in handleConnection raced the client's first
   * conversation:join (client.data.user not set yet → join
   * refused, realtime room never joined; 2026-12-16).
   */
  afterInit(server: Server) {
    server.use(async (client, next) => {
      try {
        await this.authenticate(client);
        next();
      } catch {
        next(new Error("unauthorized"));
      }
    });
  }

  private async authenticate(client: Socket) {
    {
      const cookieName = this.config.get("ACCESS_TOKEN_COOKIE", { infer: true });
      const cookies: Record<string, string> = Object.fromEntries(
        (client.handshake.headers.cookie ?? "").split(";")
          .map((part: string): string[] => part.trim().split("="))
          .filter((pair: string[]): boolean => pair.length === 2)
          .map(([k, v]: string[]): [string, string] => [k, decodeURIComponent(v)]),
      );
      const token = cookies[cookieName];
      if (!token) throw new Error("no token");
      const payload = await this.jwt.verifyAsync(token, {
        secret: this.config.get("JWT_ACCESS_SECRET", { infer: true }),
      }) as { sub: string; role: string };
      const user = await this.users.findByPk(payload.sub);
      if (!user || user.role !== payload.role || user.status === "banned")
        throw new Error("invalid user");
      const [permissions, menus] = await Promise.all([
        this.access.effectivePermissions(user),
        this.access.effectiveMenus(user),
      ]);
      client.data.user = {
        id: user.id, phone: user.phone, email: user.email, role: user.role,
        shopId: user.businessId ?? undefined,
        sellerId: user.sellerId ?? undefined,
        permissions, menus,
      };
    }
  }

  async handleConnection(client: Socket) {
    const user = client.data.user as { id: string } | undefined;
    if (!user) { client.disconnect(true); return; }
    await client.join(`user:${user.id}`);
    const sockets = this.online.get(user.id) ?? new Set<string>();
    sockets.add(client.id);
    this.online.set(user.id, sockets);
    this.server.emit("presence", { userId: user.id, online: true });
  }

  handleDisconnect(client: Socket) {
    const user = client.data.user as { id: string } | undefined;
    if (!user) return;
    const sockets = this.online.get(user.id);
    sockets?.delete(client.id);
    if (!sockets?.size) {
      this.online.delete(user.id);
      this.server.emit("presence", { userId: user.id, online: false });
    }
  }

  isOnline(userId: string): boolean {
    return this.online.has(userId);
  }

  /** REST-sent message (text/attachment) → realtime to both sides. */
  emitMessage(result: { message: unknown; conversationId: string; recipientId: string | null }) {
    this.server.to(`conversation:${result.conversationId}`)
      .emit("message:new", result.message);
    if (result.recipientId)
      this.server.to(`user:${result.recipientId}`)
        .emit("message:new", result.message);
  }

  /** Edited message → realtime update on the other side's board. */
  emitEdited(result: { message: unknown; conversationId: string; recipientId: string | null }) {
    this.server.to(`conversation:${result.conversationId}`)
      .emit("message:edited", result.message);
    if (result.recipientId)
      this.server.to(`user:${result.recipientId}`)
        .emit("message:edited", result.message);
  }

  /** Deleted message → realtime removal from both boards. */
  emitDeleted(result: { messageId: string; conversationId: string; recipientId: string | null }) {
    const payload = { messageId: result.messageId, conversationId: result.conversationId };
    this.server.to(`conversation:${result.conversationId}`)
      .emit("message:deleted", payload);
    if (result.recipientId)
      this.server.to(`user:${result.recipientId}`)
        .emit("message:deleted", payload);
  }

  @SubscribeMessage("conversation:join")
  async join(@ConnectedSocket() client: Socket, @MessageBody() body: { conversationId: string }) {
    const user = client.data.user;
    if (!user || !body?.conversationId) return { ok: false };
    try {
      await this.messaging.history(user, body.conversationId, { perPage: 10 });
    } catch (error) {
      this.logger.warn(`conversation:join failed: ${error instanceof Error ? error.message : error}`);
      return { ok: false };
    }
    await client.join(`conversation:${body.conversationId}`);
    return { ok: true };
  }

  @SubscribeMessage("message:send")
  async send(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId: string; body: string },
  ) {
    const user = client.data.user;
    if (!user) return { ok: false };
    try {
      const result = await this.messaging.send(user, body.conversationId, body.body);
      this.emitMessage(result);
      return { ok: true, message: result.message };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "failed" };
    }
  }

  @SubscribeMessage("typing")
  typing(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId: string; typing: boolean },
  ) {
    const user = client.data.user;
    if (!user || !body?.conversationId) return;
    client.to(`conversation:${body.conversationId}`)
      .emit("typing", { conversationId: body.conversationId, userId: user.id, typing: body.typing });
  }

  @SubscribeMessage("message:read")
  async read(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId: string },
  ) {
    const user = client.data.user;
    if (!user || !body?.conversationId) return { ok: false };
    try {
      const result = await this.messaging.markRead(user, body.conversationId);
      const payload = {
        conversationId: body.conversationId, byUserId: user.id,
        readAt: new Date().toISOString(),
      };
      this.server.to(`conversation:${body.conversationId}`).emit("message:read", payload);
      this.server.to(`user:${user.id}`).emit("message:read", payload);
      return { ok: true, ...result };
    } catch {
      return { ok: false };
    }
  }
}

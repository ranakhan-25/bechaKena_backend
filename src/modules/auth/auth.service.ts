import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectModel } from "@nestjs/sequelize";
import * as bcrypt from "bcryptjs";
import type { Request, Response } from "express";
import { Sequelize } from "sequelize-typescript";
import { Role } from "../../common/constants/roles";
import type { SessionUser } from "../../common/types/session-user";
import { isEmail, normaliseEmail, normalisePhone } from "../../common/utils/phone";
import { coverOf, imagesOf } from "../../common/utils/shape";
import { assertImages, collectImageFiles } from "../../common/utils/upload";
import type { Env } from "../../config/env.schema";
import { Business } from "../../database/models/business.model";
import { EmployeeJoinRequest, JoinStatus } from "../../database/models/employee-join-request.model";
import { Notification } from "../../database/models/notification.model";
import { OtpPurpose } from "../../database/models/otp-code.model";
import { User, UserStatus } from "../../database/models/user.model";
import type { ForgotPasswordDto, LoginDto, RegisterDto, ResetPasswordDto, SendOtpDto, VerifyOtpDto } from "./dto/auth.dto";
import { OtpDeliveryService } from "./otp-delivery.service";
import { OtpService } from "./otp.service";
import { TokenService } from "./token.service";
import { AccessService } from "../access/access.service";

export interface UploadedFiles { image?: Express.Multer.File[]; businessImages?: Express.Multer.File[]; businessImage?: Express.Multer.File[]; businessVideo?: Express.Multer.File[] }

@Injectable()
export class AuthService {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly sequelize: Sequelize,
    private readonly tokens: TokenService,
    private readonly otp: OtpService,
    private readonly delivery: OtpDeliveryService,
    @InjectModel(User) private readonly users: typeof User,
    @InjectModel(Business) private readonly businesses: typeof Business,
    @InjectModel(EmployeeJoinRequest) private readonly joins: typeof EmployeeJoinRequest,
    @InjectModel(Notification) private readonly notifications: typeof Notification,
    private readonly access: AccessService,
  ) {}

  private fileUrl(file?: Express.Multer.File): string | null {
    if (!file) return null;
    const base = this.config.get("PUBLIC_BASE_URL", { infer: true }).replace(/\/$/, "");
    return `${base}/uploads/${file.filename}`;
  }

  async toSessionUser(user: User): Promise<SessionUser> {
    const [permissions, menus] = await Promise.all([
      this.access.effectivePermissions(user), this.access.effectiveMenus(user),
    ]);
    const out: SessionUser = { id: user.id, name: user.name, phone: user.phone, email: user.email, role: user.role, imageUrl: user.imageUrl ?? null, permissions, menus };
    if (user.businessId) out.shopId = user.businessId;
    if (user.role === Role.SHOPKEEPER) {
      const b = (user.businessId
        ? await this.businesses.findOne({ where: { id: user.businessId, ownerId: user.id } })
        : null) ?? await this.businesses.findOne({ where: { ownerId: user.id }, order: [["createdAt", "ASC"]] });
      if (b) {
        out.shopId = b.id;
        out.business = { id: b.id, status: b.status, name: b.name, category: b.category, ownerName: b.ownerName, phone: b.phone, location: b.location, imageUrl: coverOf(b), images: imagesOf(b), videoUrl: b.videoUrl, videoName: b.videoName };
        // Profile photo is optional at registration, business photo is
        // required — without a profile photo the navbar avatar falls
        // back to the business photo instead of the name initial.
        if (!out.imageUrl) out.imageUrl = b.imageUrl ?? null;
      }
    }
    if (user.role === Role.EMPLOYEE) {
      const j = await this.joins.findOne({ where: { employeeId: user.id }, order: [["createdAt", "DESC"]] });
      out.employee = {
        businessEmail: j?.businessEmail ?? undefined,
        businessPhone: j?.businessPhone ?? undefined,
        approvalStatus: (j?.status ?? "pending") as "pending" | "approved" | "rejected",
        joinRequestId: j?.id, sellerId: user.sellerId ?? j?.sellerId ?? null,
      };
      if (user.businessId) out.shopId = user.businessId;
    }
    if (user.staffPermissions?.length) out.staffPermissions = user.staffPermissions as SessionUser["staffPermissions"];
    return out;
  }

  /**
   * Login gate (user rules, 2026-12-13/14): banned and rejected
   * accounts cannot log in (403 ACCOUNT_BANNED / ACCOUNT_REJECTED
   * so the frontend shows the big centre modal); a pending
   * কর্মচারী waits for the owner approval.
   */
  assertAccountCanLogin(user: User): void {
    if (user.status === UserStatus.BANNED)
      throw new ForbiddenException({
        code: "ACCOUNT_BANNED",
        message: "আপনার অ্যাকাউন্ট ব্যান করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।",
      });
    if (user.status === UserStatus.REJECTED)
      throw new ForbiddenException({
        code: "ACCOUNT_REJECTED",
        message: user.role === Role.EMPLOYEE
          ? "মালিক আপনার কর্মচারী অনুরোধ প্রত্যাখ্যান করেছেন"
          : "আপনার অ্যাকাউন্ট প্রত্যাখ্যান করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।",
      });
    if (user.role === Role.EMPLOYEE && user.status === UserStatus.PENDING_APPROVAL)
      throw new ForbiddenException("আপনার কর্মচারী অনুরোধ মালিকের অনুমোদনের অপেক্ষায় আছে");
    if (user.status === UserStatus.PENDING)
      throw new ForbiddenException({
        code: "ACCOUNT_PENDING",
        message: "আপনার অ্যাকাউন্ট অনুমোদনের অপেক্ষায় আছে",
      });
  }

  private async findByIdentifier(identifier: string, role: string): Promise<User | null> {
    const id = identifier.trim();
    if (isEmail(id)) return this.users.findOne({ where: { email: normaliseEmail(id), role } });
    const phone = normalisePhone(id);
    if (!phone) return null;
    return this.users.findOne({ where: { phone, role } });
  }

  /** New-registration admin notification (user rule, 2026-12-14). */
  private async notifyNewRegistration(user: User): Promise<void> {
    if (user.role === Role.ADMIN) return;
    const roleLabels: Record<string, string> = {
      CUSTOMER: "ক্রেতা", SHOPKEEPER: "ব্যবসায়ী", EMPLOYEE: "কর্মচারী",
    };
    await this.access.notifyAdmins(
      "user_registered", "নতুন ব্যবহারকারী রেজিস্ট্রেশন করেছেন",
      `${user.name} (${roleLabels[user.role] ?? user.role}) নতুন অ্যাকাউন্ট খুলেছেন।`,
      "/dashboard/users", { userId: user.id, role: user.role }, "user.view",
    );
  }

  async register(dto: RegisterDto, files: UploadedFiles, res: Response, req: Request) {
    const phone = normalisePhone(dto.phone);
    if (!phone) throw new BadRequestException("সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)");
    const email = normaliseEmail(dto.email);
    if (dto.role === Role.ADMIN) this.assertAdminRegisterAllowed(dto.adminSecret);
    const [emailTaken, phoneTaken] = await Promise.all([
      this.users.findOne({ where: { email, role: dto.role } }),
      this.users.findOne({ where: { phone, role: dto.role } }),
    ]);
    if (emailTaken) throw new ConflictException("এই ইমেইল দিয়ে এই ভূমিকায় আগেই অ্যাকাউন্ট আছে");
    if (phoneTaken) throw new ConflictException("এই মোবাইল নম্বর দিয়ে এই ভূমিকায় আগেই অ্যাকাউন্ট আছে");
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const imageUrl = this.fileUrl(files.image?.[0]);

    if (dto.role === Role.SHOPKEEPER) return this.registerBusiness(dto, files, { phone, email, passwordHash, imageUrl }, res, req);
    if (dto.role === Role.EMPLOYEE) return this.registerEmployee(dto, { phone, email, passwordHash, imageUrl });

    const user = await this.users.create({ name: dto.name.trim(), email, phone, passwordHash, role: dto.role, imageUrl, status: UserStatus.ACTIVE } as never);
    await this.notifyNewRegistration(user);
    await this.tokens.issueCookies(res, user, req);
    return { user: await this.toSessionUser(user) };
  }

  private assertAdminRegisterAllowed(secret?: string): void {
    const isProd = this.config.get("NODE_ENV", { infer: true }) === "production";
    const expected = this.config.get("ADMIN_REGISTER_SECRET", { infer: true });
    if (expected) {
      if (!secret || secret !== expected) throw new ForbiddenException("অ্যাডমিন রেজিস্ট্রেশনের অনুমতি নেই");
      return;
    }
    if (isProd || !this.config.get("ALLOW_ADMIN_REGISTER", { infer: true }))
      throw new ForbiddenException("অ্যাডমিন রেজিস্ট্রেশন বন্ধ আছে");
  }

  private async registerBusiness(dto: RegisterDto, files: UploadedFiles, base: { phone: string; email: string; passwordHash: string; imageUrl: string | null }, res: Response, req: Request) {
    const businessPhone = normalisePhone(dto.businessPhone);
    if (!dto.businessName || !dto.businessCategory || !dto.ownerName || !businessPhone || !dto.businessLocation)
      throw new BadRequestException("ব্যবসার সব তথ্য দিন (নাম, ক্যাটাগরি, মালিকের নাম, ফোন, লোকেশন)");
    const businessImageFiles = collectImageFiles(files, "businessImages", "businessImage");
    assertImages(businessImageFiles, "ব্যবসার অন্তত একটি ছবি দেওয়া বাধ্যতামূলক / At least one business photo is required");
    const businessImageUrls = businessImageFiles.map((f) => this.fileUrl(f) as string);
    const user = await this.sequelize.transaction(async (t) => {
      const u = await this.users.create({ name: dto.name.trim(), email: base.email, phone: base.phone, passwordHash: base.passwordHash, role: Role.SHOPKEEPER, imageUrl: base.imageUrl, status: UserStatus.ACTIVE } as never, { transaction: t });
      const b = await this.businesses.create({
        ownerId: u.id, name: dto.businessName!.trim(), category: dto.businessCategory!, ownerName: dto.ownerName!.trim(),
        phone: businessPhone, location: dto.businessLocation!.trim(),
        contactEmail: dto.businessEmail?.trim().toLowerCase() || base.email,
        latitude: dto.businessLatitude ?? null,
        longitude: dto.businessLongitude ?? null,
        imageUrl: businessImageUrls[0], images: businessImageUrls, videoUrl: this.fileUrl(files.businessVideo?.[0]),
        videoName: files.businessVideo?.[0]?.originalname ?? null,
        // Approval first (2026-12-14): pending until admin approves.
        status: "pending", creatorId: u.id, creatorRole: Role.SHOPKEEPER,
      } as never, { transaction: t });
      await u.update({ sellerId: u.id, businessId: b.id }, { transaction: t });
      return u;
    });
    await this.notifyNewRegistration(user);
    const pendingBusiness = user.businessId
      ? await this.businesses.findByPk(user.businessId) : null;
    if (pendingBusiness)
      await this.access.notifyAdmins(
        "business_approval", "নতুন ব্যবসা অনুমোদনের অনুরোধ",
        `“${pendingBusiness.name}” — মালিক: ${user.name}, ফোন: ${pendingBusiness.phone}, ইমেইল: ${pendingBusiness.contactEmail ?? user.email}, ক্যাটাগরি: ${pendingBusiness.category}, লোকেশন: ${pendingBusiness.location}। অনুমোদন বা প্রত্যাখ্যান করুন।`,
        "/dashboard/businesses", { businessId: pendingBusiness.id }, "business.approve",
      );
    await this.tokens.issueCookies(res, user, req);
    return { user: await this.toSessionUser(user) };
  }

  private async resolveSeller(dto: RegisterDto): Promise<{ seller: User; business: Business | null; contact: string; channel: "email" | "phone" }> {
    const businessEmail = dto.businessEmail ? normaliseEmail(dto.businessEmail) : null;
    const businessPhone = dto.businessPhone ? normalisePhone(dto.businessPhone) : null;
    if (!businessEmail && !businessPhone)
      throw new BadRequestException("ব্যবসার ইমেইল অথবা ব্যবসার ফোন নম্বর — যেকোনো একটি দিন");
    if (dto.businessPhone && !businessPhone) throw new BadRequestException("সঠিক ব্যবসার ফোন নম্বর দিন");
    let seller: User | null = null; let business: Business | null = null;
    if (businessEmail) {
      if (!dto.businessPassword) throw new BadRequestException("ব্যবসার ইমেইল দিলে ব্যবসার পাসওয়ার্ডও দিতে হবে");
      seller = await this.users.findOne({ where: { email: businessEmail, role: Role.SHOPKEEPER } });
      if (!seller || !seller.passwordHash || !(await bcrypt.compare(dto.businessPassword, seller.passwordHash)))
        throw new UnauthorizedException("ব্যবসার ইমেইল বা পাসওয়ার্ড মেলেনি");
      business = await this.businesses.findOne({ where: { ownerId: seller.id } });
    } else if (businessPhone) {
      business = await this.businesses.findOne({ where: { phone: businessPhone } });
      if (business?.ownerId) seller = await this.users.findByPk(business.ownerId);
      if (!seller) seller = await this.users.findOne({ where: { phone: businessPhone, role: Role.SHOPKEEPER } });
      if (seller && !business) business = await this.businesses.findOne({ where: { ownerId: seller.id } });
    }
    if (!seller) throw new NotFoundException("এই ইমেইল/ফোনের ব্যবসা খুঁজে পাওয়া যায়নি");
    // Pending/rejected business cannot take employees yet
    // (business approval first, 2026-12-14).
    if (business && business.status !== "approved")
      throw new ForbiddenException("এই ব্যবসা এখনো অ্যাডমিনের অনুমোদন পায়নি, তাই কর্মচারী যুক্ত হওয়া যাবে না");
    // OTP goes to the business contact given: phone if given, else email.
    return businessPhone
      ? { seller, business, contact: businessPhone, channel: "phone" }
      : { seller, business, contact: businessEmail!, channel: "email" };
  }

  private async registerEmployee(dto: RegisterDto, base: { phone: string; email: string; passwordHash: string; imageUrl: string | null }) {
    const { seller, business, contact, channel } = await this.resolveSeller(dto);
    this.delivery.assertCanDeliver(channel);
    const { user, join } = await this.sequelize.transaction(async (t) => {
      const u = await this.users.create({
        name: dto.name.trim(), email: base.email, phone: base.phone, passwordHash: base.passwordHash,
        role: Role.EMPLOYEE, imageUrl: base.imageUrl, status: UserStatus.PENDING_APPROVAL,
        sellerId: seller.id, businessId: business?.id ?? null,
      } as never, { transaction: t });
      const j = await this.joins.create({
        employeeId: u.id, sellerId: seller.id,
        businessEmail: dto.businessEmail ? normaliseEmail(dto.businessEmail) : null,
        businessPhone: dto.businessPhone ? normalisePhone(dto.businessPhone) : null,
        status: JoinStatus.PENDING,
      } as never, { transaction: t });
      return { user: u, join: j };
    });
    try {
      await this.otp.issue({ target: contact, channel, purpose: OtpPurpose.REGISTER, role: Role.EMPLOYEE, userId: user.id, joinRequestId: join.id });
    } catch (e) {
      await join.destroy({ force: true }); await user.destroy({ force: true });
      throw e;
    }
    await this.notifyNewRegistration(user);
    return { otpRequired: true as const, phone: contact, otpChannel: channel === "phone" ? ("businessPhone" as const) : ("businessEmail" as const) };
  }

  async login(dto: LoginDto, res: Response, req: Request) {
    const user = await this.findByIdentifier(dto.identifier, dto.role);
    if (!user) throw new UnauthorizedException("অ্যাকাউন্ট পাওয়া যায়নি বা তথ্য মেলেনি");
    if (!user.passwordHash) throw new UnauthorizedException("এই অ্যাকাউন্ট Google দিয়ে তৈরি, Google দিয়ে লগইন করুন");
    if (!(await bcrypt.compare(dto.password, user.passwordHash)))
      throw new UnauthorizedException("পাসওয়ার্ড মেলেনি");
    this.assertAccountCanLogin(user);
    await this.tokens.issueCookies(res, user, req);
    return { user: await this.toSessionUser(user) };
  }

  async sendOtp(dto: SendOtpDto) {
    if (dto.purpose === OtpPurpose.REGISTER) {
      // Resend employee business-contact OTP.
      const target = isEmail(dto.phone) ? normaliseEmail(dto.phone) : normalisePhone(dto.phone);
      if (!target) throw new BadRequestException("সঠিক ফোন নম্বর বা ইমেইল দিন");
      const join = await this.joins.findOne({
        where: isEmail(dto.phone) ? { businessEmail: target, status: JoinStatus.PENDING } : { businessPhone: target, status: JoinStatus.PENDING },
        order: [["createdAt", "DESC"]],
      });
      if (!join) throw new NotFoundException("কর্মচারী অনুরোধ পাওয়া যায়নি");
      const r = await this.otp.issue({ target, channel: isEmail(dto.phone) ? "email" : "phone", purpose: OtpPurpose.REGISTER, role: Role.EMPLOYEE, userId: join.employeeId, joinRequestId: join.id });
      return { otpSent: true as const, resendAfterSeconds: r.resendAfterSeconds };
    }
    if (dto.purpose === OtpPurpose.LOGIN) {
      const phone = normalisePhone(dto.phone);
      if (!phone || !dto.role) throw new BadRequestException("সঠিক মোবাইল নম্বর ও ভূমিকা দিন");
      const user = await this.users.findOne({ where: { phone, role: dto.role } });
      if (!user) throw new NotFoundException("এই নম্বরে এই ভূমিকায় অ্যাকাউন্ট পাওয়া যায়নি");
      this.assertAccountCanLogin(user);
      const r = await this.otp.issue({ target: phone, channel: "phone", purpose: OtpPurpose.LOGIN, role: dto.role as Role, userId: user.id });
      return { otpSent: true as const, resendAfterSeconds: r.resendAfterSeconds };
    }
    throw new BadRequestException("পাসওয়ার্ড ভুলে গেলে forgot-password ব্যবহার করুন");
  }

  async verifyOtp(dto: VerifyOtpDto, res: Response, req: Request) {
    if (dto.purpose === OtpPurpose.REGISTER) {
      const target = isEmail(dto.phone) ? normaliseEmail(dto.phone) : normalisePhone(dto.phone);
      if (!target) throw new BadRequestException("সঠিক ফোন নম্বর বা ইমেইল দিন");
      const record = await this.otp.verify({ target, purpose: OtpPurpose.REGISTER, role: Role.EMPLOYEE, code: dto.otp });
      const join = record.joinRequestId ? await this.joins.findByPk(record.joinRequestId) : null;
      if (!join) throw new NotFoundException("কর্মচারী অনুরোধ পাওয়া যায়নি");
      const now = new Date();
      await join.update({ otpVerifiedAt: now, requestedAt: now, status: JoinStatus.PENDING });
      const employee = await this.users.findByPk(join.employeeId);
      if (join.sellerId) {
        await this.notifications.create({
          userId: join.sellerId, type: "employee_join_request",
          title: "নতুন কর্মচারী যুক্ত হওয়ার অনুরোধ",
          body: `${employee?.name ?? "একজন কর্মচারী"} আপনার ব্যবসায় যুক্ত হতে চান। অনুমোদন বা প্রত্যাখ্যান করুন।`,
          href: "/dashboard/employees", metadata: { joinRequestId: join.id, employeeId: join.employeeId },
        } as never);
      }
      return { approvalPending: true as const, joinRequestId: join.id, status: "pending" as const };
    }
    if (dto.purpose === OtpPurpose.LOGIN) {
      const phone = normalisePhone(dto.phone);
      if (!phone || !dto.role) throw new BadRequestException("সঠিক মোবাইল নম্বর ও ভূমিকা দিন");
      const record = await this.otp.verify({ target: phone, purpose: OtpPurpose.LOGIN, role: dto.role as Role, code: dto.otp });
      const user = record.userId ? await this.users.findByPk(record.userId) : await this.users.findOne({ where: { phone, role: dto.role } });
      if (!user) throw new NotFoundException("অ্যাকাউন্ট পাওয়া যায়নি");
      this.assertAccountCanLogin(user);
      await this.tokens.issueCookies(res, user, req);
      return { user: await this.toSessionUser(user) };
    }
    throw new BadRequestException("এই কাজের জন্য OTP যাচাই প্রযোজ্য নয়");
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.findByIdentifier(dto.identifier, dto.role);
    // Same response either way (no account enumeration); OTP only if found.
    if (user) {
      const viaEmail = isEmail(dto.identifier);
      const target = viaEmail ? user.email : user.phone;
      await this.otp.issue({ target, channel: viaEmail ? "email" : "phone", purpose: OtpPurpose.PASSWORD_RESET, role: dto.role as Role, userId: user.id });
    }
    return { otpSent: true as const, resendAfterSeconds: this.config.get("OTP_RESEND_COOLDOWN_SECONDS", { infer: true }) };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const user = await this.findByIdentifier(dto.identifier, dto.role);
    if (!user) throw new NotFoundException("অ্যাকাউন্ট পাওয়া যায়নি");
    const target = isEmail(dto.identifier) ? user.email : user.phone;
    await this.otp.verify({ target, purpose: OtpPurpose.PASSWORD_RESET, role: dto.role as Role, code: dto.otp });
    await user.update({ passwordHash: await bcrypt.hash(dto.newPassword, 12) });
    await this.tokens.revokeAll(user.id);
    return { message: "পাসওয়ার্ড বদলানো হয়েছে, নতুন পাসওয়ার্ড দিয়ে লগইন করুন" };
  }

  /** Personal UI preferences (own font/size/accent only). */
  async preferences(userId: string) {
    const user = await this.users.findByPk(userId);
    if (!user) throw new UnauthorizedException("সেশন শেষ হয়ে গেছে, আবার লগইন করুন");
    return {
      font: user.uiFont ?? "default",
      fontSize: user.uiFontSize ?? "normal",
      accent: user.uiAccent ?? "emerald",
    };
  }

  async updatePreferences(
    userId: string,
    input: { font?: string; fontSize?: string; accent?: string },
  ) {
    const user = await this.users.findByPk(userId);
    if (!user) throw new UnauthorizedException("সেশন শেষ হয়ে গেছে, আবার লগইন করুন");
    const fonts = ["default", "hind-siliguri", "noto-sans-bengali", "baloo-da-2"];
    const sizes = ["small", "normal", "large"];
    const accents = ["emerald", "teal", "blue", "amber", "rose", "violet"];
    await user.update({
      uiFont: input.font && fonts.includes(input.font) ? input.font : user.uiFont,
      uiFontSize: input.fontSize && sizes.includes(input.fontSize) ? input.fontSize : user.uiFontSize,
      uiAccent: input.accent && accents.includes(input.accent) ? input.accent : user.uiAccent,
    } as never);
    return this.preferences(userId);
  }

  async me(userId: string): Promise<SessionUser> {
    const user = await this.users.findByPk(userId);
    if (!user) throw new UnauthorizedException("সেশন শেষ হয়ে গেছে, আবার লগইন করুন");
    this.assertAccountCanLogin(user);
    return this.toSessionUser(user);
  }

  async refresh(req: Request, res: Response) {
    const userId = await this.tokens.rotate(req);
    const user = await this.users.findByPk(userId);
    if (!user) { this.tokens.clearCookies(res); throw new UnauthorizedException("সেশন শেষ হয়ে গেছে, আবার লগইন করুন"); }
    this.assertAccountCanLogin(user);
    await this.tokens.issueCookies(res, user, req);
    return { user: await this.toSessionUser(user) };
  }

  async logout(req: Request, res: Response) {
    await this.tokens.revokePresented(req);
    this.tokens.clearCookies(res);
    return { message: "লগআউট করা হয়েছে" };
  }

  /** Google OAuth: create/link per-role account, then cookie session. */
  async googleLogin(profile: { googleId: string; email: string; name: string; imageUrl?: string | null }, role: Role, res: Response, req: Request): Promise<User> {
    if (role === Role.ADMIN) throw new ForbiddenException("Google দিয়ে অ্যাডমিন লগইন করা যাবে না");
    const email = normaliseEmail(profile.email);
    let user = await this.users.findOne({ where: { googleId: profile.googleId, role } });
    if (!user) user = await this.users.findOne({ where: { email, role } });
    if (user) {
      const patch: Record<string, unknown> = {};
      if (!user.googleId) patch.googleId = profile.googleId;
      if (!user.imageUrl && profile.imageUrl) patch.imageUrl = profile.imageUrl;
      if (Object.keys(patch).length) await user.update(patch as never);
    } else {
      // Google gives no phone; phone is collected later in profile.
      // Store a unique placeholder derived from google id until then.
      user = await this.users.create({
        name: profile.name || email.split("@")[0], email,
        phone: `google:${profile.googleId}`.slice(0, 32),
        passwordHash: null, role, imageUrl: profile.imageUrl ?? null,
        googleId: profile.googleId,
        status: role === Role.EMPLOYEE ? UserStatus.PENDING_APPROVAL : UserStatus.ACTIVE,
      } as never);
      if (role === Role.SHOPKEEPER) await user.update({ sellerId: user.id });
      await this.notifyNewRegistration(user);
    }
    this.assertAccountCanLogin(user);
    await this.tokens.issueCookies(res, user, req);
    return user;
  }
}

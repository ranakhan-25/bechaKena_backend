import {
  BadRequestException, ConflictException,
  Injectable, NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectModel } from "@nestjs/sequelize";
import * as bcrypt from "bcryptjs";
import { Op } from "sequelize";
import { Sequelize } from "sequelize-typescript";
import { Role } from "../../common/constants/roles";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { normaliseEmail, normalisePhone } from "../../common/utils/phone";
import { isDeleted, shapeAdminUser } from "../../common/utils/shape";
import { assertImageSizes, assertImages, collectImageFiles, uploadedFileUrl } from "../../common/utils/upload";
import type { Env } from "../../config/env.schema";
import { Business } from "../../database/models/business.model";
import { EmployeeJoinRequest, JoinStatus } from "../../database/models/employee-join-request.model";
import { User, UserStatus } from "../../database/models/user.model";
import { AccessService } from "../access/access.service";
import { TokenService } from "../auth/token.service";
import { CatalogService } from "../catalog/catalog.service";
import type {
  AdminAssignDto, AdminCreateUserDto, AdminListUsersQueryDto, AdminUpdateUserDto,
} from "./dto/admin.dto";

export interface AdminUserFiles {
  image?: Express.Multer.File[];
  businessImages?: Express.Multer.File[];
  businessImage?: Express.Multer.File[];
  businessVideo?: Express.Multer.File[];
}

function parseTicks(raw?: string): string[] | undefined {
  if (raw == null || raw === "") return undefined;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === "string");
  } catch { /* fall through */ }
  throw new BadRequestException("পারমিশন/মেনুর তথ্য ঠিকমতো পাঠানো হয়নি");
}

/**
 * Admin user management (user rule, 2026-12-14): every role/user
 * visible, create under any role incl. dynamic, update, approve,
 * reject, ban/unban, soft-delete, restore, assign role +
 * permission/menu ticks. Per-role email/phone uniqueness always;
 * banned/rejected cannot log in and sessions are revoked.
 */
@Injectable()
export class AdminUsersService {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly sequelize: Sequelize,
    private readonly access: AccessService,
    private readonly tokens: TokenService,
    private readonly catalog: CatalogService,
    @InjectModel(User) private readonly users: typeof User,
    @InjectModel(Business) private readonly businesses: typeof Business,
    @InjectModel(EmployeeJoinRequest) private readonly joins: typeof EmployeeJoinRequest,
  ) {}

  private async shape(u: User) {
    let businessName: string | null = null;
    if (u.businessId) {
      const b = await this.businesses.findByPk(u.businessId, { paranoid: false });
      businessName = b?.name ?? null;
    } else if (u.role === Role.SHOPKEEPER) {
      const b = await this.businesses.findOne({ where: { ownerId: u.id }, paranoid: false });
      businessName = b?.name ?? null;
    }
    const [permissions, menus] = await Promise.all([
      this.access.effectivePermissions(u), this.access.effectiveMenus(u),
    ]);
    return shapeAdminUser(u, { businessName, permissions, menus });
  }

  async list(q: AdminListUsersQueryDto) {
    await this.access.ensureSeeded();
    const where: Record<string, unknown> = {};
    if (q.role) where.role = q.role;
    if (q.search) {
      const like = { [Op.iLike]: `%${q.search}%` };
      where[Op.or as unknown as string] = [{ name: like }, { email: like }, { phone: like }];
    }
    const rows = await this.users.findAll({
      where, order: [["createdAt", "DESC"]], paranoid: false, limit: 500,
    });
    const filtered = q.status
      ? rows.filter((u) => {
          const status = isDeleted(u) ? "deleted"
            : u.status === UserStatus.PENDING_APPROVAL ? "pending" : u.status;
          return status === q.status;
        })
      : rows;
    return { items: await Promise.all(filtered.map((u) => this.shape(u))) };
  }

  private async find(id: string): Promise<User> {
    const user = await this.users.findByPk(id, { paranoid: false });
    if (!user) throw new NotFoundException("ব্যবহারকারী পাওয়া যায়নি");
    return user;
  }

  async get(id: string) {
    return this.shape(await this.find(id));
  }

  private async assertUnique(email: string, phone: string, role: string, exceptId?: string) {
    const [emailTaken, phoneTaken] = await Promise.all([
      this.users.findOne({ where: { email, role }, paranoid: false }),
      this.users.findOne({ where: { phone, role }, paranoid: false }),
    ]);
    if (emailTaken && emailTaken.id !== exceptId)
      throw new ConflictException("এই ইমেইল দিয়ে এই ভূমিকায় আগেই অ্যাকাউন্ট আছে");
    if (phoneTaken && phoneTaken.id !== exceptId)
      throw new ConflictException("এই মোবাইল নম্বর দিয়ে এই ভূমিকায় আগেই অ্যাকাউন্ট আছে");
  }

  async create(admin: AuthenticatedUser, dto: AdminCreateUserDto, files: AdminUserFiles) {
    await this.access.ensureSeeded();
    await this.access.assertRoleExists(dto.role);
    const phone = normalisePhone(dto.phone);
    if (!phone) throw new BadRequestException("সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)");
    const email = normaliseEmail(dto.email);
    await this.assertUnique(email, phone, dto.role);
    const permissions = parseTicks(dto.permissions);
    const menus = parseTicks(dto.menus);
    await this.access.assertValidTicks(permissions, menus, dto.role);
    assertImageSizes([files.image]);
    assertImages(collectImageFiles(files, "businessImages", "businessImage"));
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const imageUrl = uploadedFileUrl(this.config, files.image?.[0]);

    // Resolve employee business link before creating anything.
    let seller: User | null = null;
    let sellerBusiness: Business | null = null;
    if (dto.role === Role.EMPLOYEE) {
      const businessEmail = dto.businessEmail ? normaliseEmail(dto.businessEmail) : null;
      const businessPhone = dto.businessPhone ? normalisePhone(dto.businessPhone) : null;
      if (!businessEmail && !businessPhone)
        throw new BadRequestException("কর্মচারীর জন্য ব্যবসার ইমেইল অথবা ব্যবসার ফোন নম্বর — যেকোনো একটি দিন");
      if (businessEmail) {
        seller = await this.users.findOne({ where: { email: businessEmail, role: Role.SHOPKEEPER } });
        if (seller) sellerBusiness = await this.businesses.findOne({ where: { ownerId: seller.id } });
      } else if (businessPhone) {
        sellerBusiness = await this.businesses.findOne({ where: { phone: businessPhone } });
        if (sellerBusiness?.ownerId) seller = await this.users.findByPk(sellerBusiness.ownerId);
        if (!seller) seller = await this.users.findOne({ where: { phone: businessPhone, role: Role.SHOPKEEPER } });
        if (seller && !sellerBusiness)
          sellerBusiness = await this.businesses.findOne({ where: { ownerId: seller.id } });
      }
      if (!seller) throw new NotFoundException("এই ইমেইল/ফোনের ব্যবসা খুঁজে পাওয়া যায়নি");
    }
    if (dto.role === Role.SHOPKEEPER) {
      const businessPhone = normalisePhone(dto.businessPhone);
      if (!dto.businessName || !dto.businessCategory || !dto.ownerName || !businessPhone || !dto.businessLocation)
        throw new BadRequestException("ব্যবসার সব তথ্য দিন (নাম, ক্যাটাগরি, মালিকের নাম, ফোন, লোকেশন)");
      if (!collectImageFiles(files, "businessImages", "businessImage").length) throw new BadRequestException("ব্যবসার অন্তত একটি ছবি দেওয়া বাধ্যতামূলক / At least one business photo is required");
    }

    const user = await this.sequelize.transaction(async (t) => {
      const u = await this.users.create({
        name: dto.name.trim(), email, phone, passwordHash, role: dto.role,
        imageUrl,
        status: dto.status === "pending" ? UserStatus.PENDING : UserStatus.ACTIVE,
        permissions: permissions ?? null, menus: menus ?? null,
        createdBy: admin.id,
        sellerId: dto.role === Role.EMPLOYEE ? seller?.id ?? null : null,
        businessId: dto.role === Role.EMPLOYEE ? sellerBusiness?.id ?? null : null,
      } as never, { transaction: t });
      if (dto.role === Role.SHOPKEEPER) await u.update({ sellerId: u.id }, { transaction: t });
      if (dto.role === Role.EMPLOYEE && seller) {
        await this.joins.create({
          employeeId: u.id, sellerId: seller.id,
          businessEmail: dto.businessEmail ? normaliseEmail(dto.businessEmail) : null,
          businessPhone: dto.businessPhone ? normalisePhone(dto.businessPhone) : null,
          otpVerifiedAt: new Date(), requestedAt: new Date(),
          status: JoinStatus.APPROVED, decidedAt: new Date(), decidedBy: admin.id,
        } as never, { transaction: t });
      }
      return u;
    });

    if (dto.role === Role.SHOPKEEPER) {
      const business = await this.catalog.insertBusiness({
        dto: {
          businessName: dto.businessName!, businessCategory: dto.businessCategory!,
          ownerName: dto.ownerName!, businessPhone: dto.businessPhone!,
          businessLocation: dto.businessLocation!,
        },
        files, ownerId: user.id, creatorId: admin.id,
        creatorRole: Role.ADMIN, actor: admin,
      });
      await user.update({ businessId: business.id });
    }
    await this.access.audit(admin, "user.create", "user", user.id, null,
      { role: user.role, email: user.email });
    return this.shape(user);
  }

  async update(admin: AuthenticatedUser, id: string, dto: AdminUpdateUserDto) {
    const user = await this.find(id);
    const before = { name: user.name, email: user.email, phone: user.phone, role: user.role, status: user.status };
    const role = dto.role ?? user.role;
    if (dto.role) await this.access.assertRoleExists(dto.role);
    const email = dto.email ? normaliseEmail(dto.email) : user.email;
    const phone = dto.phone ? normalisePhone(dto.phone) : user.phone;
    if (dto.phone && !phone) throw new BadRequestException("সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)");
    await this.assertUnique(email, phone!, role, user.id);
    await this.access.assertValidTicks(dto.permissions, dto.menus, role);
    const patch: Record<string, unknown> = {};
    if (dto.name) patch.name = dto.name.trim();
    if (dto.email) patch.email = email;
    if (dto.phone) patch.phone = phone;
    if (dto.role) {
      patch.role = dto.role;
      if (dto.role === Role.SHOPKEEPER && !user.sellerId) patch.sellerId = user.id;
    }
    if (dto.permissions !== undefined) patch.permissions = dto.permissions;
    if (dto.menus !== undefined) patch.menus = dto.menus;
    if (dto.status) {
      if (dto.status === "deleted") {
        await user.update(patch as never);
        await user.destroy();
        await this.tokens.revokeAll(user.id);
        await this.access.audit(admin, "user.delete", "user", user.id, before, { status: "deleted" });
        return this.shape(user);
      }
      patch.status = dto.status === "pending" && role === Role.EMPLOYEE
        ? UserStatus.PENDING_APPROVAL
        : dto.status;
      if (isDeleted(user)) await user.restore();
    }
    await user.update(patch as never);
    if (dto.status === "banned" || dto.status === "rejected")
      await this.tokens.revokeAll(user.id);
    await this.access.audit(admin, "user.update", "user", user.id, before,
      { name: user.name, email: user.email, phone: user.phone, role: user.role, status: user.status });
    return this.shape(user);
  }

  async assign(admin: AuthenticatedUser, id: string, dto: AdminAssignDto) {
    const user = await this.find(id);
    await this.access.assertRoleExists(dto.role);
    await this.access.assertValidTicks(dto.permissions ?? undefined, dto.menus ?? undefined, dto.role);
    if (dto.role !== user.role)
      await this.assertUnique(user.email, user.phone, dto.role, user.id);
    const before = { role: user.role, permissions: user.permissions, menus: user.menus };
    await user.update({
      role: dto.role, permissions: dto.permissions, menus: dto.menus,
      ...(dto.role === Role.SHOPKEEPER && !user.sellerId ? { sellerId: user.id } : {}),
    } as never);
    await this.access.audit(admin, "user.assign", "user", user.id,
      before as Record<string, unknown>,
      { role: dto.role, permissions: dto.permissions, menus: dto.menus });
    return this.shape(user);
  }

  private async action(
    admin: AuthenticatedUser, id: string,
    kind: "approve" | "reject" | "ban" | "unban" | "delete" | "restore",
  ) {
    const user = await this.find(id);
    if (user.id === admin.id && (kind === "ban" || kind === "delete" || kind === "reject"))
      throw new BadRequestException("নিজের অ্যাকাউন্টে এই কাজ করা যাবে না");
    const before = { status: isDeleted(user) ? "deleted" : user.status };
    if (kind === "delete") {
      await user.destroy();
      await this.tokens.revokeAll(user.id);
    } else {
      if (isDeleted(user)) await user.restore();
      const status = kind === "approve" || kind === "unban" || kind === "restore"
        ? UserStatus.ACTIVE
        : kind === "reject" ? UserStatus.REJECTED : UserStatus.BANNED;
      await user.update({ status } as never);
      if (kind === "reject" || kind === "ban") await this.tokens.revokeAll(user.id);
      if (kind === "approve" && user.role === Role.EMPLOYEE) {
        await this.joins.update(
          { status: JoinStatus.APPROVED, decidedAt: new Date(), decidedBy: admin.id },
          { where: { employeeId: user.id, status: JoinStatus.PENDING } },
        );
      }
    }
    await this.access.audit(admin, `user.${kind}`, "user", user.id, before,
      { status: kind === "delete" ? "deleted" : user.status });
    return this.shape(user);
  }

  approve(admin: AuthenticatedUser, id: string) { return this.action(admin, id, "approve"); }
  reject(admin: AuthenticatedUser, id: string) { return this.action(admin, id, "reject"); }
  ban(admin: AuthenticatedUser, id: string) { return this.action(admin, id, "ban"); }
  unban(admin: AuthenticatedUser, id: string) { return this.action(admin, id, "unban"); }
  delete(admin: AuthenticatedUser, id: string) { return this.action(admin, id, "delete"); }
  restore(admin: AuthenticatedUser, id: string) { return this.action(admin, id, "restore"); }
}

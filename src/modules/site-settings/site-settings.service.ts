import { BadRequestException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectModel } from "@nestjs/sequelize";
import type { Env } from "../../config/env.schema";
import { RoleRecord } from "../../database/models/role.model";
import { SiteSetting } from "../../database/models/site-setting.model";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { assertImageSizes, uploadedFileUrl } from "../../common/utils/upload";
import { AccessService } from "../access/access.service";

/** Settings-dropdown keys admin may manage (grows item by item). */
export const SITE_SETTING_KEYS = [
  "landingHero",
  "landingSlider",
  "landingCategoryArch",
  "landingCustomer",
  "landingBusiness",
  "landingGrowth",
  "landingCustomerBenefits",
  "landingCollections",
  "landingShowcase",
  "landingTestimonials",
  "shopProductsBanner",
  "shopBusinessesBanner",
  "shopMarketsBanner",
  "aboutPage",
  "packagesBanner",
  "contactBanner",
  "logoContact",
  "footer",
] as const;
export type SiteSettingKey = (typeof SITE_SETTING_KEYS)[number];

/**
 * Site settings storage (Admin → সেটিংস dropdown, user
 * 2026-12-14): one JSONB value per key. Public landing reads the
 * saved value; null = built-in frontend config fallback. Every
 * save/reset/upload is audit-logged.
 */
@Injectable()
export class SiteSettingsService {
  constructor(
    @InjectModel(SiteSetting) private readonly settings: typeof SiteSetting,
    @InjectModel(RoleRecord) private readonly roles: typeof RoleRecord,
    private readonly access: AccessService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private assertKey(key: string): SiteSettingKey {
    if (!(SITE_SETTING_KEYS as readonly string[]).includes(key))
      throw new BadRequestException(`অজানা সেটিংস: ${key}`);
    return key as SiteSettingKey;
  }

  /**
   * Audience dimension (user, 2026-12-14): admin may set every
   * Settings item separately per role — presentation only.
   * "guest" = not-logged-in variant + fallback default (plain key,
   * so pre-audience rows keep working); role variants live under
   * "key:audience". Dynamic role keys are accepted as-is.
   */
  assertAudience(audience?: string): string {
    const raw = (audience ?? "guest").trim() || "guest";
    // Built-in role keys normalise to their short audience keys
    // (existing saved variants); admin is never an audience.
    const byRoleKey: Record<string, string> = {
      all: "guest", CUSTOMER: "customer",
      SHOPKEEPER: "business", EMPLOYEE: "employee",
    };
    const value = byRoleKey[raw] ?? raw;
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(value))
      throw new BadRequestException("অজানা audience");
    return value;
  }

  /**
   * Dynamic audiences (user, 2026-12-14): guest + the built-in
   * customer/business/employee variants + ANY admin-created role
   * (audience key = role key), so a new role automatically gets
   * its own settings tab/version. Unknown keys are rejected for
   * admin read/write; public rendering falls back to guest so a
   * deleted/renamed role never breaks the site.
   */
  private async resolveAudience(audience: string | undefined, strict: boolean): Promise<string> {
    const value = this.assertAudience(audience);
    if (["guest", "customer", "business", "employee"].includes(value)) return value;
    if (value !== "ADMIN") {
      const role = await this.roles.findOne({ where: { key: value } }).catch(() => null);
      if (role) return value;
    }
    if (strict) throw new BadRequestException("অজানা audience");
    return "guest";
  }

  /** Session role -> settings audience. Admin/guest see default. */
  audienceForRole(role?: string | null): string {
    switch (role) {
      case "CUSTOMER":
        return "customer";
      case "SHOPKEEPER":
        return "business";
      case "EMPLOYEE":
        return "employee";
      case "ADMIN":
      case undefined:
      case null:
      case "":
        return "guest";
      default:
        // Dynamic role key as-is; a malformed legacy value falls
        // back to guest instead of breaking public rendering.
        return /^[A-Za-z0-9_-]{1,64}$/.test(role) ? role : "guest";
    }
  }

  private storageKey(key: SiteSettingKey, audience: string): string {
    return audience === "guest" ? key : `${key}:${audience}`;
  }

  /**
   * Fallback chain per item: role variant -> guest variant
   * -> null (frontend built-in config). exactValue is the saved
   * value for THIS audience only (admin form labelling/copy).
   */
  async get(key: string, audience?: string, strict = false) {
    const valid = this.assertKey(key);
    const aud = await this.resolveAudience(audience, strict);
    const exact = await this.settings.findOne({
      where: { key: this.storageKey(valid, aud) },
    });
    let row = exact;
    if ((!row || row.value == null) && aud !== "guest") {
      row = await this.settings.findOne({ where: { key: valid } });
    }
    return {
      key: valid,
      audience: aud,
      value: row?.value ?? null,
      exactValue: exact?.value ?? null,
      updatedAt: row?.get("updatedAt") ?? null,
    };
  }

  async save(admin: AuthenticatedUser, key: string, value: object, audience?: string) {
    const valid = this.assertKey(key);
    const aud = await this.resolveAudience(audience, true);
    const storageKey = this.storageKey(valid, aud);
    const [row] = await this.settings.findOrCreate({
      where: { key: storageKey },
      defaults: { key: storageKey, value: null, updatedBy: null } as never,
    });
    const before = row.value;
    await row.update({ value, updatedBy: admin.id } as never);
    await this.access.audit(admin, "settings.update", "site_setting", storageKey, { value: before }, { value });
    return this.get(valid, aud);
  }

  /**
   * Customer section save: background must stay a LIGHT colour
   * (project rule — no black/dark section backgrounds, dark text
   * must stay readable). Relative luminance floor 0.55.
   */
  async saveAudience(
    admin: AuthenticatedUser,
    key: "landingCustomer" | "landingBusiness" | "landingGrowth" | "landingCustomerBenefits" | "landingCollections" | "landingShowcase" | "landingTestimonials" | "shopProductsBanner" | "shopBusinessesBanner" | "shopMarketsBanner" | "aboutPage" | "packagesBanner" | "contactBanner" | "logoContact" | "footer",
    dto: object & { backgroundColor?: string },
    audience?: string,
  ) {
    const hex = (dto.backgroundColor ?? "#ffffff").replace("#", "");
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (luminance < 0.55)
      throw new BadRequestException("ব্যাকগ্রাউন্ড হালকা রঙ হতে হবে, গাঢ়/কালো রঙ দেওয়া যাবে না");
    return this.save(admin, key, dto, audience);
  }

  /** Reset to built-in defaults: clear the saved value. */
  async reset(admin: AuthenticatedUser, key: string, audience?: string) {
    const valid = this.assertKey(key);
    const aud = await this.resolveAudience(audience, true);
    const storageKey = this.storageKey(valid, aud);
    const row = await this.settings.findOne({ where: { key: storageKey } });
    if (row) {
      const before = row.value;
      await row.update({ value: null, updatedBy: admin.id } as never);
      await this.access.audit(admin, "settings.reset", "site_setting", storageKey, { value: before }, { value: null });
    }
    return this.get(valid, aud);
  }

  /** Single image upload for Settings forms (JPG/PNG/WebP ≤5MB). */
  async uploadImage(admin: AuthenticatedUser, file?: Express.Multer.File) {
    if (!file) throw new BadRequestException("ছবি বেছে নিন");
    assertImageSizes([[file]]);
    const url = uploadedFileUrl(this.config, file);
    await this.access.audit(admin, "settings.upload", "site_setting", null, null, { url });
    return { url };
  }
}

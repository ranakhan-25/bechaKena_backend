import { BadRequestException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectModel } from "@nestjs/sequelize";
import type { Env } from "../../config/env.schema";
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
    private readonly access: AccessService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private assertKey(key: string): SiteSettingKey {
    if (!(SITE_SETTING_KEYS as readonly string[]).includes(key))
      throw new BadRequestException(`অজানা সেটিংস: ${key}`);
    return key as SiteSettingKey;
  }

  async get(key: string) {
    const valid = this.assertKey(key);
    const row = await this.settings.findOne({ where: { key: valid } });
    return {
      key: valid,
      value: row?.value ?? null,
      updatedAt: row?.get("updatedAt") ?? null,
    };
  }

  async save(admin: AuthenticatedUser, key: string, value: object) {
    const valid = this.assertKey(key);
    const [row] = await this.settings.findOrCreate({
      where: { key: valid },
      defaults: { key: valid, value: null, updatedBy: null } as never,
    });
    const before = row.value;
    await row.update({ value, updatedBy: admin.id } as never);
    await this.access.audit(admin, "settings.update", "site_setting", valid, { value: before }, { value });
    return this.get(valid);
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
  ) {
    const hex = (dto.backgroundColor ?? "#ffffff").replace("#", "");
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (luminance < 0.55)
      throw new BadRequestException("ব্যাকগ্রাউন্ড হালকা রঙ হতে হবে, গাঢ়/কালো রঙ দেওয়া যাবে না");
    return this.save(admin, key, dto);
  }

  /** Reset to built-in defaults: clear the saved value. */
  async reset(admin: AuthenticatedUser, key: string) {
    const valid = this.assertKey(key);
    const row = await this.settings.findOne({ where: { key: valid } });
    if (row) {
      const before = row.value;
      await row.update({ value: null, updatedBy: admin.id } as never);
      await this.access.audit(admin, "settings.reset", "site_setting", valid, { value: before }, { value: null });
    }
    return this.get(valid);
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

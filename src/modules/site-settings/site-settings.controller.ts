import {
  Body, Controller, Delete, Get, Param, Post, Put,
  UploadedFile, UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "../../common/constants/roles";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { RequirePermission } from "../../common/decorators/require-permission.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { catalogUploadOptions } from "../../common/utils/upload";
import {
  AboutPageSettingDto, ContactBannerSettingDto, FooterSettingDto, LogoContactSettingDto, LandingCategoryArchSettingDto, LandingCollectionsSettingDto,
  LandingCustomerBenefitsSettingDto, LandingCustomerSettingDto,
  LandingHeroSettingDto, LandingShowcaseSettingDto, LandingSliderSettingDto,
  LandingTestimonialsSettingDto, PageBannerSettingDto,
} from "./dto/site-settings.dto";
import { SiteSettingsService } from "./site-settings.service";

/** Public landing read: saved value or null (frontend fallback). */
@ApiTags("public")
@Controller("public/site-settings")
export class PublicSiteSettingsController {
  constructor(private readonly settings: SiteSettingsService) {}

  @Public() @Get(":key")
  @ApiOperation({ summary: "Public site setting (landing hero/slider/category CMS)" })
  get(@Param("key") key: string) { return this.settings.get(key); }
}

/**
 * Admin Settings-dropdown CMS (user 2026-12-14): ADMIN role +
 * settings.view/settings.update permission, enforced server-side.
 */
@ApiTags("admin") @ApiCookieAuth() @Roles(Role.ADMIN)
@Controller("admin/site-settings")
export class AdminSiteSettingsController {
  constructor(private readonly settings: SiteSettingsService) {}

  @Get(":key") @RequirePermission("settings.view")
  get(@Param("key") key: string) { return this.settings.get(key); }

  @Put("landing-hero") @RequirePermission("settings.update")
  saveHero(@CurrentUser() admin: AuthenticatedUser, @Body() dto: LandingHeroSettingDto) {
    return this.settings.save(admin, "landingHero", dto);
  }

  @Put("landing-slider") @RequirePermission("settings.update")
  saveSlider(@CurrentUser() admin: AuthenticatedUser, @Body() dto: LandingSliderSettingDto) {
    return this.settings.save(admin, "landingSlider", dto);
  }

  @Put("landing-category-arch") @RequirePermission("settings.update")
  saveCategoryArch(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingCategoryArchSettingDto,
  ) {
    return this.settings.save(admin, "landingCategoryArch", dto);
  }

  @Put("landing-customer") @RequirePermission("settings.update")
  saveCustomer(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingCustomerSettingDto,
  ) {
    return this.settings.saveAudience(admin, "landingCustomer", dto);
  }

  @Put("landing-business") @RequirePermission("settings.update")
  saveBusiness(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingCustomerSettingDto,
  ) {
    return this.settings.saveAudience(admin, "landingBusiness", dto);
  }

  @Put("landing-growth") @RequirePermission("settings.update")
  saveGrowth(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingCustomerSettingDto,
  ) {
    return this.settings.saveAudience(admin, "landingGrowth", dto);
  }

  @Put("landing-customer-benefits") @RequirePermission("settings.update")
  saveCustomerBenefits(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingCustomerBenefitsSettingDto,
  ) {
    return this.settings.saveAudience(admin, "landingCustomerBenefits", dto);
  }

  @Put("landing-collections") @RequirePermission("settings.update")
  saveCollections(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingCollectionsSettingDto,
  ) {
    return this.settings.saveAudience(admin, "landingCollections", dto);
  }

  @Put("landing-showcase") @RequirePermission("settings.update")
  saveShowcase(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingShowcaseSettingDto,
  ) {
    return this.settings.saveAudience(admin, "landingShowcase", dto);
  }

  @Put("landing-testimonials") @RequirePermission("settings.update")
  saveTestimonials(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingTestimonialsSettingDto,
  ) {
    return this.settings.saveAudience(admin, "landingTestimonials", dto);
  }

  @Put("shop-products-banner") @RequirePermission("settings.update")
  saveShopProductsBanner(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: PageBannerSettingDto,
  ) {
    return this.settings.saveAudience(admin, "shopProductsBanner", dto);
  }

  @Put("shop-businesses-banner") @RequirePermission("settings.update")
  saveShopBusinessesBanner(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: PageBannerSettingDto,
  ) {
    return this.settings.saveAudience(admin, "shopBusinessesBanner", dto);
  }

  @Put("shop-markets-banner") @RequirePermission("settings.update")
  saveShopMarketsBanner(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: PageBannerSettingDto,
  ) {
    return this.settings.saveAudience(admin, "shopMarketsBanner", dto);
  }

  @Put("about-page") @RequirePermission("settings.update")
  saveAboutPage(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: AboutPageSettingDto,
  ) {
    return this.settings.saveAudience(admin, "aboutPage", dto);
  }

  @Put("packages-banner") @RequirePermission("settings.update")
  savePackagesBanner(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: PageBannerSettingDto,
  ) {
    return this.settings.saveAudience(admin, "packagesBanner", dto);
  }

  @Put("contact-banner") @RequirePermission("settings.update")
  saveContactBanner(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: ContactBannerSettingDto,
  ) {
    return this.settings.saveAudience(admin, "contactBanner", dto);
  }

  @Put("logo-contact") @RequirePermission("settings.update")
  saveLogoContact(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LogoContactSettingDto,
  ) {
    return this.settings.saveAudience(admin, "logoContact", dto);
  }

  @Put("footer") @RequirePermission("settings.update")
  saveFooter(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: FooterSettingDto,
  ) {
    return this.settings.saveAudience(admin, "footer", dto);
  }

  @Delete(":key") @RequirePermission("settings.update")
  reset(@CurrentUser() admin: AuthenticatedUser, @Param("key") key: string) {
    return this.settings.reset(admin, key);
  }

  @Post("upload") @RequirePermission("settings.update")
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileInterceptor("image", catalogUploadOptions))
  upload(
    @CurrentUser() admin: AuthenticatedUser,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.settings.uploadImage(admin, file);
  }
}

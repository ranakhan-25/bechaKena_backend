import {
  Body, Controller, Delete, Get, Param, Post, Put, Query, Req,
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
  @ApiOperation({ summary: "Public site setting, audience resolved from session role" })
  get(
    @Param("key") key: string,
    @Req() req: { user?: AuthenticatedUser },
  ) {
    return this.settings.get(key, this.settings.audienceForRole(req.user?.role));
  }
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
  get(@Param("key") key: string, @Query("audience") audience?: string) {
    return this.settings.get(key, audience, true);
  }

  @Put("landing-hero") @RequirePermission("settings.update")
  saveHero(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingHeroSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.save(admin, "landingHero", dto, audience);
  }

  @Put("landing-slider") @RequirePermission("settings.update")
  saveSlider(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingSliderSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.save(admin, "landingSlider", dto, audience);
  }

  @Put("landing-category-arch") @RequirePermission("settings.update")
  saveCategoryArch(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingCategoryArchSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.save(admin, "landingCategoryArch", dto, audience);
  }

  @Put("landing-customer") @RequirePermission("settings.update")
  saveCustomer(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingCustomerSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.saveAudience(admin, "landingCustomer", dto, audience);
  }

  @Put("landing-business") @RequirePermission("settings.update")
  saveBusiness(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingCustomerSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.saveAudience(admin, "landingBusiness", dto, audience);
  }

  @Put("landing-growth") @RequirePermission("settings.update")
  saveGrowth(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingCustomerSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.saveAudience(admin, "landingGrowth", dto, audience);
  }

  @Put("landing-customer-benefits") @RequirePermission("settings.update")
  saveCustomerBenefits(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingCustomerBenefitsSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.saveAudience(admin, "landingCustomerBenefits", dto, audience);
  }

  @Put("landing-collections") @RequirePermission("settings.update")
  saveCollections(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingCollectionsSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.saveAudience(admin, "landingCollections", dto, audience);
  }

  @Put("landing-showcase") @RequirePermission("settings.update")
  saveShowcase(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingShowcaseSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.saveAudience(admin, "landingShowcase", dto, audience);
  }

  @Put("landing-testimonials") @RequirePermission("settings.update")
  saveTestimonials(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LandingTestimonialsSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.saveAudience(admin, "landingTestimonials", dto, audience);
  }

  @Put("shop-products-banner") @RequirePermission("settings.update")
  saveShopProductsBanner(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: PageBannerSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.saveAudience(admin, "shopProductsBanner", dto, audience);
  }

  @Put("shop-businesses-banner") @RequirePermission("settings.update")
  saveShopBusinessesBanner(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: PageBannerSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.saveAudience(admin, "shopBusinessesBanner", dto, audience);
  }

  @Put("shop-markets-banner") @RequirePermission("settings.update")
  saveShopMarketsBanner(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: PageBannerSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.saveAudience(admin, "shopMarketsBanner", dto, audience);
  }

  @Put("about-page") @RequirePermission("settings.update")
  saveAboutPage(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: AboutPageSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.saveAudience(admin, "aboutPage", dto, audience);
  }

  @Put("packages-banner") @RequirePermission("settings.update")
  savePackagesBanner(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: PageBannerSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.saveAudience(admin, "packagesBanner", dto, audience);
  }

  @Put("contact-banner") @RequirePermission("settings.update")
  saveContactBanner(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: ContactBannerSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.saveAudience(admin, "contactBanner", dto, audience);
  }

  @Put("logo-contact") @RequirePermission("settings.update")
  saveLogoContact(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: LogoContactSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.saveAudience(admin, "logoContact", dto, audience);
  }

  @Put("footer") @RequirePermission("settings.update")
  saveFooter(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: FooterSettingDto,
    @Query("audience") audience?: string,
  ) {
    return this.settings.saveAudience(admin, "footer", dto, audience);
  }

  @Delete(":key") @RequirePermission("settings.update")
  reset(
    @CurrentUser() admin: AuthenticatedUser,
    @Param("key") key: string,
    @Query("audience") audience?: string,
  ) {
    return this.settings.reset(admin, key, audience);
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

import { Type } from "class-transformer";
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional,
  Max, Min,
  IsString, Matches, MaxLength, MinLength, ValidateNested,
} from "class-validator";

/**
 * Landing CMS DTOs (Admin → সেটিংস dropdown, user 2026-12-14).
 * Every field the Settings forms collect is validated here and
 * stored in site_settings.value — no frontend field is dropped.
 * Image src: site path (/img1.jpg) or absolute URL (uploaded
 * /uploads/... URL or admin-pasted link).
 */
const SRC = /^(\/|https?:\/\/)/;
const HEX = /^#[0-9a-fA-F]{6}$/;

class ImageDto {
  @IsString() @Matches(SRC, { message: "ছবির লিংক ঠিক নয়" }) @MaxLength(2048) src!: string;
  @IsString() @MaxLength(255) altBn!: string;
  @IsString() @MaxLength(255) altEn!: string;
}

class HeroCategoryTagDto {
  @IsString() @MinLength(1) @MaxLength(120) label!: string;
  @IsString() @MinLength(1) @MaxLength(120) query!: string;
}

class HeroStatLabelsDto {
  @IsString() @MinLength(1) @MaxLength(120) totalBusinesses!: string;
  @IsString() @MinLength(1) @MaxLength(120) totalMarkets!: string;
  @IsString() @MinLength(1) @MaxLength(120) totalCategories!: string;
  @IsString() @MinLength(1) @MaxLength(120) totalProducts!: string;
}

class HeroCopyDto {
  @IsString() @MinLength(1) @MaxLength(255) titlePart1!: string;
  @IsString() @Matches(HEX, { message: "রঙ #RRGGBB আকারে হতে হবে" }) titlePart1Color!: string;
  @IsString() @MinLength(1) @MaxLength(255) titlePart2!: string;
  @IsString() @Matches(HEX, { message: "রঙ #RRGGBB আকারে হতে হবে" }) titlePart2Color!: string;
  @IsString() @MinLength(1) @MaxLength(1000) subtitle!: string;
  @IsString() @MinLength(1) @MaxLength(120) ctaLabel!: string;
  @IsString() @MinLength(1) @MaxLength(120) ctaLoggedInLabel!: string;
  @IsString() @MinLength(1) @MaxLength(120) searchLabel!: string;
  @IsString() @MinLength(1) @MaxLength(255) searchPlaceholder!: string;
  @IsString() @MinLength(1) @MaxLength(120) locationLabel!: string;
  @IsString() @MinLength(1) @MaxLength(255) locationPlaceholder!: string;
  @IsString() @MinLength(1) @MaxLength(120) searchButtonLabel!: string;
  @IsString() @MinLength(1) @MaxLength(500) emptyQueryMessage!: string;
  @ValidateNested() @Type(() => HeroStatLabelsDto) statLabels!: HeroStatLabelsDto;
  @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true })
  @Type(() => HeroCategoryTagDto) categories!: HeroCategoryTagDto[];
}

export class LandingHeroSettingDto {
  @ValidateNested() @Type(() => HeroCopyDto) bn!: HeroCopyDto;
  @ValidateNested() @Type(() => HeroCopyDto) en!: HeroCopyDto;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(12)
  @IsString({ each: true }) @Matches(SRC, { each: true, message: "ছবির লিংক ঠিক নয়" })
  @MaxLength(2048, { each: true }) backgroundImages!: string[];
  @IsArray() @ArrayMaxSize(4) @ValidateNested({ each: true })
  @Type(() => ImageDto) floatingImages!: ImageDto[];
}

class SliderImageDto extends ImageDto {
  @IsString() @Matches(SRC, { message: "লিংক ঠিক নয়" }) @MaxLength(2048) href!: string;
}

export class LandingSliderSettingDto {
  @IsString() @MinLength(1) @MaxLength(255) ariaLabelBn!: string;
  @IsString() @MinLength(1) @MaxLength(255) ariaLabelEn!: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @ValidateNested({ each: true })
  @Type(() => SliderImageDto) images!: SliderImageDto[];
}

class CategoryArchItemDto {
  /** "image" arch, or the gradient "offers" tile (no image). */
  @IsIn(["image", "offers"]) kind!: string;
  @IsString() @MinLength(1) @MaxLength(120) labelBn!: string;
  @IsString() @MinLength(1) @MaxLength(120) labelEn!: string;
  @IsString() @MaxLength(120) queryBn!: string;
  @IsString() @MaxLength(120) queryEn!: string;
  @IsOptional() @IsString() @Matches(SRC, { message: "ছবির লিংক ঠিক নয়" })
  @MaxLength(2048) image?: string;
  @IsString() @MaxLength(255) altBn!: string;
  @IsString() @MaxLength(255) altEn!: string;
  /** Gradient tile centre text (offers item only). */
  @IsOptional() @IsString() @MaxLength(120) archTextBn?: string;
  @IsOptional() @IsString() @MaxLength(120) archTextEn?: string;
  @IsBoolean() isActive!: boolean;
}

class CategoryArchBannerDto {
  @IsString() @MinLength(1) @MaxLength(255) titleBn!: string;
  @IsString() @MinLength(1) @MaxLength(255) titleEn!: string;
  @IsString() @MinLength(1) @MaxLength(255) brandBn!: string;
  @IsString() @MinLength(1) @MaxLength(255) brandEn!: string;
  @IsString() @MinLength(1) @MaxLength(500) taglineBn!: string;
  @IsString() @MinLength(1) @MaxLength(500) taglineEn!: string;
  @IsString() @Matches(SRC, { message: "ছবির লিংক ঠিক নয়" }) @MaxLength(2048) image!: string;
  @IsString() @MaxLength(255) altBn!: string;
  @IsString() @MaxLength(255) altEn!: string;
  @IsString() @MinLength(1) @MaxLength(120) ctaLabelBn!: string;
  @IsString() @MinLength(1) @MaxLength(120) ctaLabelEn!: string;
  @IsString() @Matches(SRC, { message: "লিংক ঠিক নয়" }) @MaxLength(2048) ctaHref!: string;
}

export class LandingCategoryArchSettingDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(12) @ValidateNested({ each: true })
  @Type(() => CategoryArchItemDto) items!: CategoryArchItemDto[];
  @ValidateNested() @Type(() => CategoryArchBannerDto) banner!: CategoryArchBannerDto;
}

class AudienceItemDto {
  @IsString() @MinLength(1) @MaxLength(255) title!: string;
  @IsString() @MinLength(1) @MaxLength(1000) description!: string;
}

class AudienceCopyDto {
  @IsString() @MinLength(1) @MaxLength(255) title!: string;
  @IsString() @MinLength(1) @MaxLength(1000) description!: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(12) @ValidateNested({ each: true })
  @Type(() => AudienceItemDto) items!: AudienceItemDto[];
}

/** Landing customer audience section: light bg + left image + texts. */
export class LandingCustomerSettingDto {
  @IsString() @Matches(HEX, { message: "রঙ #RRGGBB আকারে হতে হবে" }) backgroundColor!: string;
  @IsString() @Matches(SRC, { message: "ছবির লিংক ঠিক নয়" }) @MaxLength(2048) image!: string;
  @IsString() @MaxLength(255) altBn!: string;
  @IsString() @MaxLength(255) altEn!: string;
  @ValidateNested() @Type(() => AudienceCopyDto) bn!: AudienceCopyDto;
  @ValidateNested() @Type(() => AudienceCopyDto) en!: AudienceCopyDto;
}

/** Landing customer-benefits: light bg + texts + bottom images. */
export class LandingCustomerBenefitsSettingDto {
  @IsString() @Matches(HEX, { message: "রঙ #RRGGBB আকারে হতে হবে" }) backgroundColor!: string;
  @ValidateNested() @Type(() => AudienceCopyDto) bn!: AudienceCopyDto;
  @ValidateNested() @Type(() => AudienceCopyDto) en!: AudienceCopyDto;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(12) @ValidateNested({ each: true })
  @Type(() => ImageDto) images!: ImageDto[];
}

class CollectionCardDto {
  @IsString() @MinLength(1) @MaxLength(255) titleBn!: string;
  @IsString() @MinLength(1) @MaxLength(255) titleEn!: string;
  @IsString() @MinLength(1) @MaxLength(500) subtitleBn!: string;
  @IsString() @MinLength(1) @MaxLength(500) subtitleEn!: string;
  @IsString() @Matches(SRC, { message: "ছবির লিংক ঠিক নয়" }) @MaxLength(2048) image!: string;
  @IsString() @MaxLength(255) altBn!: string;
  @IsString() @MaxLength(255) altEn!: string;
  @IsString() @MinLength(1) @MaxLength(120) ctaLabelBn!: string;
  @IsString() @MinLength(1) @MaxLength(120) ctaLabelEn!: string;
  @IsString() @Matches(SRC, { message: "লিংক ঠিক নয়" }) @MaxLength(2048) href!: string;
}

class HeadingCopyDto {
  @IsString() @MinLength(1) @MaxLength(255) title!: string;
  @IsString() @MinLength(1) @MaxLength(1000) description!: string;
}

/** Landing collections: light bg + heading + overlay cards. */
export class LandingCollectionsSettingDto {
  @IsString() @Matches(HEX, { message: "রঙ #RRGGBB আকারে হতে হবে" }) backgroundColor!: string;
  @ValidateNested() @Type(() => HeadingCopyDto) bn!: HeadingCopyDto;
  @ValidateNested() @Type(() => HeadingCopyDto) en!: HeadingCopyDto;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(8) @ValidateNested({ each: true })
  @Type(() => CollectionCardDto) items!: CollectionCardDto[];
}

class ShowcaseCopyDto {
  @IsString() @MinLength(1) @MaxLength(255) title!: string;
  @IsString() @MinLength(1) @MaxLength(255) hashtag!: string;
}

/** Landing showcase: centre texts, collage images, blurred bg. */
export class LandingShowcaseSettingDto {
  @ValidateNested() @Type(() => ShowcaseCopyDto) bn!: ShowcaseCopyDto;
  @ValidateNested() @Type(() => ShowcaseCopyDto) en!: ShowcaseCopyDto;
  @IsString() @Matches(SRC, { message: "ছবির লিংক ঠিক নয়" }) @MaxLength(2048)
  backgroundImage!: string;
  @IsInt() @Min(0) @Max(40) backgroundBlurPx!: number;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(12) @ValidateNested({ each: true })
  @Type(() => ImageDto) images!: ImageDto[];
}

class TestimonialsCopyDto {
  @IsString() @MinLength(1) @MaxLength(255) title!: string;
  @IsString() @MinLength(1) @MaxLength(1000) description!: string;
  @IsString() @MaxLength(1000) exampleNote!: string;
  @IsString() @MinLength(1) @MaxLength(120) exampleLabel!: string;
  @IsString() @MinLength(1) @MaxLength(120) previousLabel!: string;
  @IsString() @MinLength(1) @MaxLength(120) nextLabel!: string;
}

class TestimonialEntryDto {
  @IsString() @MinLength(1) @MaxLength(2000) quoteBn!: string;
  @IsString() @MinLength(1) @MaxLength(2000) quoteEn!: string;
  @IsString() @MaxLength(255) nameBn!: string;
  @IsString() @MaxLength(255) nameEn!: string;
  @IsString() @MinLength(1) @MaxLength(255) roleBn!: string;
  @IsString() @MinLength(1) @MaxLength(255) roleEn!: string;
  @IsString() @MaxLength(2048) avatar!: string;
  @IsBoolean() isExample!: boolean;
  @IsBoolean() isActive!: boolean;
}

/** Landing testimonials: heading/note + entries (example flag). */
export class LandingTestimonialsSettingDto {
  @IsString() @Matches(HEX, { message: "রঙ #RRGGBB আকারে হতে হবে" }) backgroundColor!: string;
  @ValidateNested() @Type(() => TestimonialsCopyDto) bn!: TestimonialsCopyDto;
  @ValidateNested() @Type(() => TestimonialsCopyDto) en!: TestimonialsCopyDto;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @ValidateNested({ each: true })
  @Type(() => TestimonialEntryDto) items!: TestimonialEntryDto[];
}

class PageBannerCopyDto {
  @IsString() @MinLength(1) @MaxLength(255) title!: string;
  @IsString() @MinLength(1) @MaxLength(1000) subtitle!: string;
  @IsString() @MaxLength(120) buttonLabel!: string;
}

/** Shop/page banner: light bg + texts + banner images. */
export class PageBannerSettingDto {
  @IsString() @Matches(HEX, { message: "রঙ #RRGGBB আকারে হতে হবে" }) backgroundColor!: string;
  @ValidateNested() @Type(() => PageBannerCopyDto) bn!: PageBannerCopyDto;
  @ValidateNested() @Type(() => PageBannerCopyDto) en!: PageBannerCopyDto;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(6) @ValidateNested({ each: true })
  @Type(() => ImageDto) images!: ImageDto[];
}

class AboutPageCopyDto {
  @IsString() @MinLength(1) @MaxLength(120) eyebrow!: string;
  @IsString() @MinLength(1) @MaxLength(255) title!: string;
  @IsString() @MinLength(1) @MaxLength(1000) subtitle!: string;
}

class AboutJourneyRowDto {
  @IsIn(["store", "cart", "ledger", "users", "ahead"]) icon!: string;
  @IsString() @MinLength(1) @MaxLength(255) titleBn!: string;
  @IsString() @MinLength(1) @MaxLength(255) titleEn!: string;
  @IsString() @MinLength(1) @MaxLength(2000) descriptionBn!: string;
  @IsString() @MinLength(1) @MaxLength(2000) descriptionEn!: string;
  @IsString() @Matches(SRC, { message: "ছবির লিংক ঠিক নয়" }) @MaxLength(2048) image!: string;
  @IsString() @MaxLength(255) altBn!: string;
  @IsString() @MaxLength(255) altEn!: string;
}

class LandingAboutPointDto {
  @IsString() @MinLength(1) @MaxLength(255) titleBn!: string;
  @IsString() @MinLength(1) @MaxLength(255) titleEn!: string;
  @IsString() @MinLength(1) @MaxLength(2000) descriptionBn!: string;
  @IsString() @MinLength(1) @MaxLength(2000) descriptionEn!: string;
  @IsString() @Matches(SRC, { message: "লিংক ঠিক নয়" }) @MaxLength(2048) href!: string;
  @IsString() @MinLength(1) @MaxLength(120) linkLabelBn!: string;
  @IsString() @MinLength(1) @MaxLength(120) linkLabelEn!: string;
  @IsString() @Matches(SRC, { message: "লিংক ঠিক নয়" }) @MaxLength(2048) hrefLoggedIn!: string;
  @IsString() @MinLength(1) @MaxLength(120) linkLabelLoggedInBn!: string;
  @IsString() @MinLength(1) @MaxLength(120) linkLabelLoggedInEn!: string;
}

/** About page journey + landing About section (separate configs). */
export class AboutPageSettingDto {
  @ValidateNested() @Type(() => AboutPageCopyDto) bn!: AboutPageCopyDto;
  @ValidateNested() @Type(() => AboutPageCopyDto) en!: AboutPageCopyDto;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(12) @ValidateNested({ each: true })
  @Type(() => AboutJourneyRowDto) rows!: AboutJourneyRowDto[];
  @ValidateNested() @Type(() => HeadingCopyDto) landingBn!: HeadingCopyDto;
  @ValidateNested() @Type(() => HeadingCopyDto) landingEn!: HeadingCopyDto;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(8) @ValidateNested({ each: true })
  @Type(() => LandingAboutPointDto) landingPoints!: LandingAboutPointDto[];
}

class ContactBannerCopyDto {
  @IsString() @MinLength(1) @MaxLength(255) title!: string;
  @IsString() @MaxLength(500) subtitle!: string;
}

/** Contact page banner: title/subtitle + background image. */
export class ContactBannerSettingDto {
  @ValidateNested() @Type(() => ContactBannerCopyDto) bn!: ContactBannerCopyDto;
  @ValidateNested() @Type(() => ContactBannerCopyDto) en!: ContactBannerCopyDto;
  @IsString() @Matches(SRC, { message: "ছবির লিংক ঠিক নয়" }) @MaxLength(2048) image!: string;
  @IsString() @MaxLength(255) altBn!: string;
  @IsString() @MaxLength(255) altEn!: string;
}

class SocialLinksDto {
  @IsString() @MaxLength(2048) facebook!: string;
  @IsString() @MaxLength(2048) instagram!: string;
  @IsString() @MaxLength(2048) twitter!: string;
}

/** Logo images + contact information (empty = not shown). */
export class LogoContactSettingDto {
  @IsString() @Matches(SRC, { message: "ছবির লিংক ঠিক নয়" }) @MaxLength(2048) navbarLogo!: string;
  @IsString() @MaxLength(2048) footerLogo!: string;
  @IsBoolean() footerSameAsNavbar!: boolean;
  @IsString() @MaxLength(255) email!: string;
  @IsArray() @ArrayMaxSize(3)
  @IsString({ each: true }) @MaxLength(40, { each: true }) phones!: string[];
  @IsString() @MaxLength(500) addressBn!: string;
  @IsString() @MaxLength(500) addressEn!: string;
  @ValidateNested() @Type(() => SocialLinksDto) socials!: SocialLinksDto;
}

class FooterCopyDto {
  @IsString() @MinLength(1) @MaxLength(1000) description!: string;
  @IsString() @MinLength(1) @MaxLength(120) quickLinksTitle!: string;
  @IsString() @MinLength(1) @MaxLength(120) dashboardTitle!: string;
  @IsString() @MinLength(1) @MaxLength(500) note!: string;
}

class FooterLinkDto {
  @IsString() @MinLength(1) @MaxLength(120) labelBn!: string;
  @IsString() @MinLength(1) @MaxLength(120) labelEn!: string;
  @IsString() @Matches(SRC, { message: "লিংক ঠিক নয়" }) @MaxLength(2048) href!: string;
}

/** Footer background (colour or blurred image) + footer texts. */
export class FooterSettingDto {
  @IsIn(["colour", "image"]) backgroundType!: string;
  @IsString() @Matches(HEX, { message: "রঙ #RRGGBB আকারে হতে হবে" }) backgroundColor!: string;
  @IsString() @MaxLength(2048) backgroundImage!: string;
  @IsInt() @Min(0) @Max(40) backgroundBlurPx!: number;
  @ValidateNested() @Type(() => FooterCopyDto) bn!: FooterCopyDto;
  @ValidateNested() @Type(() => FooterCopyDto) en!: FooterCopyDto;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(8) @ValidateNested({ each: true })
  @Type(() => FooterLinkDto) dashboardLinks!: FooterLinkDto[];
  /** Bottom strip image; empty = no image shown (no public file yet). */
  @IsString() @MaxLength(2048) bottomImage!: string;
  @IsString() @MaxLength(255) bottomImageAltBn!: string;
  @IsString() @MaxLength(255) bottomImageAltEn!: string;
  @IsBoolean() showBottomImage!: boolean;
}

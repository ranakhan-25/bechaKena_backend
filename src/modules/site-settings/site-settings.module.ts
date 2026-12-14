import { Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { SiteSetting } from "../../database/models/site-setting.model";
import {
  AdminSiteSettingsController, PublicSiteSettingsController,
} from "./site-settings.controller";
import { SiteSettingsService } from "./site-settings.service";

/** Admin Settings-dropdown CMS storage/API (landing hero etc.). */
@Module({
  imports: [SequelizeModule.forFeature([SiteSetting])],
  controllers: [PublicSiteSettingsController, AdminSiteSettingsController],
  providers: [SiteSettingsService],
})
export class SiteSettingsModule {}

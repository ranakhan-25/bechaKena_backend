import { Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { BakiCustomer } from "../../database/models/baki-customer.model";
import { BakiEntry } from "../../database/models/baki-entry.model";
import { BakiController } from "./baki.controller";
import { BakiService } from "./baki.service";

@Module({
  imports: [SequelizeModule.forFeature([BakiCustomer, BakiEntry])],
  controllers: [BakiController],
  providers: [BakiService],
  exports: [BakiService],
})
export class BakiModule {}

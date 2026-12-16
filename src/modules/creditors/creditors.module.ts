import { Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { Creditor } from "../../database/models/creditor.model";
import { CreditorEntry } from "../../database/models/creditor-entry.model";
import { CreditorsController } from "./creditors.controller";
import { CreditorsService } from "./creditors.service";

@Module({
  imports: [SequelizeModule.forFeature([Creditor, CreditorEntry])],
  controllers: [CreditorsController],
  providers: [CreditorsService],
})
export class CreditorsModule {}

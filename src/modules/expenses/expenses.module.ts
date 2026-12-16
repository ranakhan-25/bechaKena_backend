import { Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { Expense } from "../../database/models/expense.model";
import { Product } from "../../database/models/product.model";
import { ExpensesController } from "./expenses.controller";
import { ExpensesService } from "./expenses.service";

@Module({
  imports: [SequelizeModule.forFeature([Expense, Product])],
  controllers: [ExpensesController],
  providers: [ExpensesService],
})
export class ExpensesModule {}

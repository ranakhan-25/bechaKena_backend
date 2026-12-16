import { Body, Controller, Delete, Get, Param, Post, Query } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "../../common/constants/roles";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/require-permission.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { CreateExpenseDto } from "./dto/expenses.dto";
import { ExpensesService } from "./expenses.service";

@ApiTags("expenses") @ApiCookieAuth()
@Controller("expenses")
export class ExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get()
  @ApiOperation({ summary: "Own expenses + today/month/year/category/product summary" })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query("page") page?: string, @Query("perPage") perPage?: string,
    @Query("search") search?: string, @Query("category") category?: string,
    @Query("period") period?: string,
  ) {
    return this.expenses.list(user, {
      page: Number(page) || undefined, perPage: Number(perPage) || undefined,
      search, category, period,
    });
  }

  @Get(":id")
  @ApiOperation({ summary: "Single expense details (own scope; dashboard details page)" })
  details(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.expenses.details(user, id);
  }

  @Post() @Roles(Role.SHOPKEEPER, Role.EMPLOYEE, Role.ADMIN) @RequirePermission("expense.create")
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateExpenseDto) {
    return this.expenses.create(user, dto);
  }

  @Delete(":id") @Roles(Role.SHOPKEEPER, Role.ADMIN)
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.expenses.remove(user, id);
  }
}

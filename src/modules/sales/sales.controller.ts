import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "../../common/constants/roles";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/require-permission.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { CreateSaleDto } from "./dto/sales.dto";
import { SalesService } from "./sales.service";

@ApiTags("sales") @ApiCookieAuth()
@Controller("sales")
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Get()
  @ApiOperation({ summary: "Own sales: counter + delivered online, day/month/year summary" })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query("page") page?: string, @Query("perPage") perPage?: string,
    @Query("search") search?: string, @Query("payment") payment?: string,
    @Query("period") period?: string,
  ) {
    return this.sales.list(user, {
      page: Number(page) || undefined, perPage: Number(perPage) || undefined,
      search, payment, period,
    });
  }

  @Get(":id")
  @ApiOperation({ summary: "Single sale details (own scope; dashboard details page)" })
  details(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.sales.details(user, id);
  }

  @Post() @Roles(Role.SHOPKEEPER, Role.EMPLOYEE, Role.ADMIN) @RequirePermission("sale.create")
  @ApiOperation({ summary: "Counter sale entry (stock decreases, audit)" })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateSaleDto) {
    return this.sales.create(user, dto);
  }
}

import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { Role } from "../../common/constants/roles";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/require-permission.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { BakiService } from "./baki.service";
import { CreateBakiCustomerDto, CreateBakiEntryDto, UpdateBakiCustomerDto } from "./dto/baki.dto";

@ApiTags("baki") @ApiCookieAuth()
@Controller("baki")
export class BakiController {
  constructor(private readonly baki: BakiService) {}

  @Get("customers")
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query("page") page?: string, @Query("perPage") perPage?: string,
    @Query("search") search?: string, @Query("filter") filter?: string,
  ) {
    return this.baki.listCustomers(user, {
      page: Number(page) || undefined, perPage: Number(perPage) || undefined, search, filter,
    });
  }

  @Post("customers") @Roles(Role.SHOPKEEPER, Role.EMPLOYEE, Role.ADMIN) @RequirePermission("baki.create")
  createCustomer(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateBakiCustomerDto) {
    return this.baki.createCustomer(user, dto);
  }

  @Get("my-account")
  myAccount(@CurrentUser() user: AuthenticatedUser) { return this.baki.myAccount(user); }

  @Get("my-account/:id")
  myAccountDetails(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.baki.myAccountDetails(user, id);
  }

  @Post("entries/:id/flag")
  flag(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.baki.flagEntry(user, id);
  }

  @Get("customers/:id")
  details(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.baki.customerDetails(user, id);
  }

  @Patch("customers/:id")
  update(
    @CurrentUser() user: AuthenticatedUser, @Param("id") id: string,
    @Body() dto: UpdateBakiCustomerDto,
  ) { return this.baki.updateCustomer(user, id, dto); }

  @Post("customers/:id/entries") @Roles(Role.SHOPKEEPER, Role.EMPLOYEE, Role.ADMIN)
  addEntry(
    @CurrentUser() user: AuthenticatedUser, @Param("id") id: string,
    @Body() dto: CreateBakiEntryDto,
  ) { return this.baki.addEntry(user, id, dto); }
}

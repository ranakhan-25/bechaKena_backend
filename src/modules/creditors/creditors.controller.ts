import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { Role } from "../../common/constants/roles";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { CreditorsService } from "./creditors.service";
import { CreateCreditorDto, CreateCreditorEntryDto } from "./dto/creditors.dto";

@ApiTags("creditors") @ApiCookieAuth() @Roles(Role.SHOPKEEPER, Role.ADMIN)
@Controller("creditors")
export class CreditorsController {
  constructor(private readonly creditors: CreditorsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query("page") page?: string, @Query("perPage") perPage?: string,
    @Query("search") search?: string, @Query("filter") filter?: string,
  ) {
    return this.creditors.list(user, {
      page: Number(page) || undefined, perPage: Number(perPage) || undefined, search, filter,
    });
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateCreditorDto) {
    return this.creditors.create(user, dto);
  }

  @Get(":id")
  details(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.creditors.details(user, id);
  }

  @Post(":id/entries")
  addEntry(
    @CurrentUser() user: AuthenticatedUser, @Param("id") id: string,
    @Body() dto: CreateCreditorEntryDto,
  ) { return this.creditors.addEntry(user, id, dto); }
}

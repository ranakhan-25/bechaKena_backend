import { Controller, Get, Param, Post } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "../../common/constants/roles";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermission } from "../../common/decorators/require-permission.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { EmployeesService } from "./employees.service";

@ApiTags("employees") @ApiCookieAuth()
@Controller("employees")
export class EmployeesController {
  constructor(private readonly employees: EmployeesService) {}
  @Get("join-requests") @Roles(Role.SHOPKEEPER) @RequirePermission("employee.view")
  @ApiOperation({ summary: "Owner: own business employee join requests" })
  list(@CurrentUser() user: AuthenticatedUser) { return this.employees.listJoinRequests(user); }

  @Post("join-requests/:id/approve") @Roles(Role.SHOPKEEPER) @RequirePermission("employee.approve")
  approve(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) { return this.employees.approve(user, id); }

  @Post("join-requests/:id/reject") @Roles(Role.SHOPKEEPER) @RequirePermission("employee.reject")
  reject(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) { return this.employees.reject(user, id); }
}

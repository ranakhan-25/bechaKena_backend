import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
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
  @Get() @Roles(Role.SHOPKEEPER, Role.ADMIN)
  listEmployees(
    @CurrentUser() user: AuthenticatedUser,
    @Query("page") page?: string, @Query("perPage") perPage?: string,
    @Query("search") search?: string, @Query("status") status?: string,
  ) {
    return this.employees.listEmployees(user, {
      page: Number(page) || undefined, perPage: Number(perPage) || undefined, search, status,
    });
  }

  @Get(":id/performance") @Roles(Role.SHOPKEEPER, Role.ADMIN)
  performance(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.employees.performance(user, id);
  }

  @Patch(":id/designation") @Roles(Role.SHOPKEEPER, Role.ADMIN)
  setDesignation(
    @CurrentUser() user: AuthenticatedUser, @Param("id") id: string,
    @Body() dto: { designation: string },
  ) { return this.employees.setDesignation(user, id, dto.designation); }

  @Post() @Roles(Role.SHOPKEEPER, Role.ADMIN)
  createEmployee(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: { name: string; phone: string; email: string; password: string;
      designation?: string; salary?: number; permissions?: string[] },
  ) { return this.employees.createEmployee(user, dto); }

  @Patch(":id/status") @Roles(Role.SHOPKEEPER, Role.ADMIN)
  setStatus(
    @CurrentUser() user: AuthenticatedUser, @Param("id") id: string,
    @Body() dto: { active: boolean },
  ) { return this.employees.setEmployeeStatus(user, id, dto.active); }

  @Get("join-requests") @Roles(Role.SHOPKEEPER) @RequirePermission("employee.view")
  @ApiOperation({ summary: "Owner: own business employee join requests" })
  list(@CurrentUser() user: AuthenticatedUser) { return this.employees.listJoinRequests(user); }

  @Post("join-requests/:id/approve") @Roles(Role.SHOPKEEPER) @RequirePermission("employee.approve")
  approve(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) { return this.employees.approve(user, id); }

  @Post("join-requests/:id/reject") @Roles(Role.SHOPKEEPER) @RequirePermission("employee.reject")
  reject(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) { return this.employees.reject(user, id); }
}

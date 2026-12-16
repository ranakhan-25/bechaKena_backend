import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { InjectModel } from "@nestjs/sequelize";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { RoleRecord } from "../../database/models/role.model";
import { User } from "../../database/models/user.model";
import { AccessService } from "./access.service";

@ApiTags("access") @ApiCookieAuth()
@Controller()
export class SidebarMenusController {
  constructor(
    private readonly access: AccessService,
    @InjectModel(User) private readonly users: typeof User,
    @InjectModel(RoleRecord) private readonly roles: typeof RoleRecord,
  ) {}

  @Get("sidebar-menus")
  @ApiOperation({ summary: "Dynamic sidebar menus for the logged-in user (role defaults + per-user ticks)" })
  async mine(@CurrentUser() auth: AuthenticatedUser) {
    const user = await this.users.findByPk(auth.id);
    if (!user) return { items: [] };
    return { items: await this.access.sidebarMenusFor(user) };
  }

  /** Public role list (built-in public + dynamic) for the login select. */
  @Public() @Get("roles")
  @ApiOperation({ summary: "Public roles for login select (admin excluded)" })
  async publicRoles() {
    await this.access.ensureSeeded();
    const rows = await this.roles.findAll({ order: [["createdAt", "ASC"]] });
    return {
      items: rows
        .filter((r) => r.key !== "ADMIN")
        .map((r) => ({ key: r.key, nameBn: r.nameBn, nameEn: r.nameEn, isBuiltIn: r.isBuiltIn })),
    };
  }
}

import { Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { FollowsService } from "./follows.service";

@ApiTags("business-follows")
@Controller("business-follows")
export class FollowsController {
  constructor(private readonly follows: FollowsService) {}

  @Post(":businessId/toggle") @ApiCookieAuth()
  @ApiOperation({ summary: "Follow/unfollow a business (not own)" })
  toggle(@CurrentUser() user: AuthenticatedUser, @Param("businessId") businessId: string) {
    return this.follows.toggle(user, businessId);
  }

  @Public() @Get(":businessId/status")
  @ApiOperation({ summary: "Follower count + am I following (optional auth)" })
  status(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param("businessId") businessId: string,
  ) {
    return this.follows.status(user, businessId);
  }

  @Get("mine/list") @ApiCookieAuth()
  @ApiOperation({ summary: "My followed businesses (search/pagination)" })
  mine(
    @CurrentUser() user: AuthenticatedUser,
    @Query("page") page?: string, @Query("perPage") perPage?: string,
    @Query("search") search?: string,
  ) {
    return this.follows.mine(user, {
      page: Number(page) || undefined, perPage: Number(perPage) || undefined, search,
    });
  }

  @Get("mine/followers") @ApiCookieAuth()
  @ApiOperation({ summary: "ব্যবসায়ী: follower count of own businesses" })
  myFollowers(@CurrentUser() user: AuthenticatedUser) {
    return this.follows.myBusinessFollowers(user);
  }
}

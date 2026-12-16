import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "../../common/constants/roles";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { CreateOrderDto, PaymentNumbersDto } from "./dto/orders.dto";
import { OrdersService } from "./orders.service";

@ApiTags("orders") @ApiCookieAuth()
@Controller("orders")
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post() @Roles(Role.CUSTOMER)
  @ApiOperation({ summary: "ক্রেতা orders a product (server price/stock, bKash/Nagad manual TrxID)" })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateOrderDto) {
    return this.orders.create(user, dto);
  }

  @Get("mine")
  @ApiOperation({ summary: "Own orders (customer) / own-shop orders (seller, employee)" })
  mine(
    @CurrentUser() user: AuthenticatedUser,
    @Query("page") page?: string, @Query("perPage") perPage?: string,
    @Query("search") search?: string, @Query("status") status?: string,
    @Query("payment") payment?: string,
  ) {
    return this.orders.mine(user, {
      page: Number(page) || undefined, perPage: Number(perPage) || undefined,
      search, status, payment,
    });
  }

  @Get(":id")
  @ApiOperation({ summary: "Single order details (own scope; dashboard details page)" })
  details(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.orders.details(user, id);
  }

  @Patch(":id/status") @Roles(Role.SHOPKEEPER, Role.EMPLOYEE, Role.ADMIN)
  @ApiOperation({ summary: "Pack / deliver / cancel an order (customer notified)" })
  setStatus(
    @CurrentUser() user: AuthenticatedUser, @Param("id") id: string,
    @Body() dto: { status: string },
  ) { return this.orders.setStatus(user, id, dto.status); }

  @Post(":id/confirm") @Roles(Role.SHOPKEEPER, Role.EMPLOYEE)
  @ApiOperation({ summary: "Seller/employee verifies TrxID and confirms" })
  confirm(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.orders.decide(user, id, "confirm");
  }

  @Post(":id/reject") @Roles(Role.SHOPKEEPER, Role.EMPLOYEE)
  @ApiOperation({ summary: "Seller/employee rejects (stock restored)" })
  reject(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.orders.decide(user, id, "reject");
  }

  @Patch("business/:businessId/payment-numbers") @Roles(Role.SHOPKEEPER)
  @ApiOperation({ summary: "Owner sets business bKash/Nagad payment numbers" })
  paymentNumbers(
    @CurrentUser() user: AuthenticatedUser,
    @Param("businessId") businessId: string,
    @Body() dto: PaymentNumbersDto,
  ) { return this.orders.setPaymentNumbers(user, businessId, dto); }
}

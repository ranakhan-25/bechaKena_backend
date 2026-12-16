import { Body, Controller, Get, Param, Patch, Post, Query, Res } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Role } from "../../common/constants/roles";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { SslcommerzService } from "./sslcommerz.service";
import { Roles } from "../../common/decorators/roles.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { CreateOrderDto, PaymentNumbersDto } from "./dto/orders.dto";
import { OrdersService } from "./orders.service";

@ApiTags("orders") @ApiCookieAuth()
@Controller("orders")
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly sslcommerz: SslcommerzService,
  ) {}

  @Post() @Roles(Role.CUSTOMER)
  @ApiOperation({ summary: "ক্রেতা orders a product (server price/stock, bKash/Nagad manual TrxID)" })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateOrderDto) {
    return this.orders.create(user, dto);
  }

  @Public() @Get("payment/options")
  @ApiOperation({ summary: "Checkout payment options (SSLCommerz on/test mode)" })
  paymentOptions() { return this.orders.paymentOptions(); }

  // SSLCommerz callbacks: browser success/fail/cancel (form POST,
  // redirect back to the frontend) + server-to-server IPN.
  // Validation inside the service decides — never the redirect.
  @Public() @Post("payment/sslcommerz/success")
  async sslSuccess(@Body() body: Record<string, string>, @Res() res: { redirect: (url: string) => void }) {
    const { orderId, result } = await this.orders.sslcommerzCallback("success", body);
    res.redirect(this.sslcommerz.frontendReturn(result, orderId));
  }

  @Public() @Post("payment/sslcommerz/fail")
  async sslFail(@Body() body: Record<string, string>, @Res() res: { redirect: (url: string) => void }) {
    const { orderId, result } = await this.orders.sslcommerzCallback("fail", body);
    res.redirect(this.sslcommerz.frontendReturn(result, orderId));
  }

  @Public() @Post("payment/sslcommerz/cancel")
  async sslCancel(@Body() body: Record<string, string>, @Res() res: { redirect: (url: string) => void }) {
    const { orderId, result } = await this.orders.sslcommerzCallback("cancel", body);
    res.redirect(this.sslcommerz.frontendReturn(result, orderId));
  }

  @Public() @Post("payment/sslcommerz/ipn")
  @ApiOperation({ summary: "SSLCommerz IPN (idempotent, validation-API checked)" })
  async sslIpn(@Body() body: Record<string, string>) {
    const { result } = await this.orders.sslcommerzCallback("ipn", body);
    return { received: true, result };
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

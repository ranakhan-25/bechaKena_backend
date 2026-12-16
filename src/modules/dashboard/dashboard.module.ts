import { Controller, Get, Module } from "@nestjs/common";
import { SequelizeModule } from "@nestjs/sequelize";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { AuthenticatedUser } from "../../common/types/authenticated-user";
import { BakiCustomer } from "../../database/models/baki-customer.model";
import { BakiEntry } from "../../database/models/baki-entry.model";
import { Business } from "../../database/models/business.model";
import { BusinessFollow } from "../../database/models/business-follow.model";
import { ContactMessage } from "../../database/models/contact-message.model";
import { Conversation } from "../../database/models/conversation.model";
import { Creditor } from "../../database/models/creditor.model";
import { CreditorEntry } from "../../database/models/creditor-entry.model";
import { Expense } from "../../database/models/expense.model";
import { Market } from "../../database/models/market.model";
import { Message } from "../../database/models/message.model";
import { Notification } from "../../database/models/notification.model";
import { Order } from "../../database/models/order.model";
import { Product } from "../../database/models/product.model";
import { Sale } from "../../database/models/sale.model";
import { User } from "../../database/models/user.model";
import { Wishlist } from "../../database/models/wishlist.model";
import { DashboardSummaryService } from "./dashboard-summary.service";

@ApiTags("dashboard") @ApiCookieAuth()
@Controller("dashboard")
class DashboardController {
  constructor(private readonly summaryService: DashboardSummaryService) {}

  @Get("summary")
  @ApiOperation({ summary: "Role-scoped real dashboard summary numbers + series" })
  summary(@CurrentUser() user: AuthenticatedUser) {
    return this.summaryService.summary(user);
  }
}

@Module({
  imports: [SequelizeModule.forFeature([
    Sale, Order, Product, BakiCustomer, BakiEntry, Creditor, CreditorEntry,
    Expense, User, Business, Market, ContactMessage, Notification, Wishlist,
    BusinessFollow, Conversation, Message,
  ])],
  controllers: [DashboardController],
  providers: [DashboardSummaryService],
})
export class DashboardModule {}

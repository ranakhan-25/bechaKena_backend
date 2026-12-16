import { ForbiddenException } from '@nestjs/common';

import { Role } from '../constants/roles';
import type { AuthenticatedUser } from '../types/authenticated-user';

/**
 * Ownership checks — the second half of data security after roles.
 * Every service that touches shop or customer data must call these
 * (or scope its query the same way) so one role/account can never
 * read or change another account's data.
 */
export function assertShopAccess(user: AuthenticatedUser, shopId: string): void {
  if (user.role === Role.ADMIN) {
    return;
  }
  if (user.role !== Role.SHOPKEEPER || user.shopId !== shopId) {
    throw new ForbiddenException('You do not have access to this shop');
  }
}

export function assertCustomerAccess(user: AuthenticatedUser, customerId: string): void {
  if (user.role === Role.ADMIN) {
    return;
  }
  if (user.role !== Role.CUSTOMER || user.id !== customerId) {
    throw new ForbiddenException('You do not have access to this customer data');
  }
}

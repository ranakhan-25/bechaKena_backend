/**
 * Roles shared with the frontend. Keep in sync with
 * bechaKena_frontend/src/lib/constants/roles.ts — this backend copy is
 * the authority; every API enforces role + ownership server-side.
 */
export enum Role {
  CUSTOMER = 'CUSTOMER',
  SHOPKEEPER = 'SHOPKEEPER',
  EMPLOYEE = 'EMPLOYEE',
  ADMIN = 'ADMIN',
}

/** Limited permissions a shop owner can give to staff accounts. */
export enum StaffPermission {
  SALE_ENTRY = 'SALE_ENTRY',
  PRODUCT_STOCK = 'PRODUCT_STOCK',
  LEDGER_REPORTS = 'LEDGER_REPORTS',
}

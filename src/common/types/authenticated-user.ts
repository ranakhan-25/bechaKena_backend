import type { StaffPermission } from '../constants/roles';

/**
 * The user attached to every authenticated request (from the JWT,
 * re-checked against the DB in JwtStrategy). Controllers/services
 * must scope every query by this user — a customer only ever sees
 * their own data, a shopkeeper/staff only their shop's.
 * `role` is a built-in key or an admin-created dynamic role key.
 * `permissions`/`menus` are the EFFECTIVE tick sets (per-user
 * override, else role defaults) resolved server-side.
 */
export interface AuthenticatedUser {
  id: string;
  phone: string;
  email?: string;
  sellerId?: string;
  role: string;
  /** Set for shopkeepers and their staff. */
  shopId?: string;
  /** True when this is a staff account (not the shop owner). */
  isStaff?: boolean;
  /** Staff only; owners have full access to their own shop. */
  staffPermissions?: StaffPermission[];
  permissions: string[];
  menus: string[];
}

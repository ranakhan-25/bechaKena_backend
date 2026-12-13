import type { Role, StaffPermission } from '../constants/roles';

/**
 * The user attached to every authenticated request (from the JWT).
 * Controllers/services must scope every query by this user — a customer
 * only ever sees their own data, a shopkeeper/staff only their shop's.
 */
export interface AuthenticatedUser {
  id: string;
  phone: string;
  email?: string;
  sellerId?: string;
  role: Role;
  /** Set for shopkeepers and their staff. */
  shopId?: string;
  /** True when this is a staff account (not the shop owner). */
  isStaff?: boolean;
  /** Staff only; owners have full access to their own shop. */
  staffPermissions?: StaffPermission[];
}

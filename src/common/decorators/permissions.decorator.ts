import { SetMetadata } from '@nestjs/common';

import type { StaffPermission } from '../constants/roles';

export const PERMISSIONS_KEY = 'staff_permissions';

/**
 * Restrict a route for staff accounts. Shop owners and admins always
 * pass; staff must hold every listed permission. Enforced by
 * StaffPermissionsGuard.
 */
export const RequireStaffPermissions = (...permissions: StaffPermission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

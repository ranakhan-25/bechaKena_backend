import { SetMetadata } from "@nestjs/common";
export const REQUIRED_PERMISSION_KEY = "required_permission";
/**
 * Granular action permission (module.action, user rule
 * 2026-12-14), enforced server-side by PermissionGuard on top of
 * login + role. Admin holds every permission.
 */
export const RequirePermission = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSION_KEY, permissions);

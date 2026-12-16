import type { StaffPermission } from "../constants/roles";
export interface BusinessInfo { id?: string; status?: string; name: string; category: string; ownerName: string; phone: string; location: string; imageUrl?: string | null; images?: string[]; videoUrl?: string | null; videoName?: string | null; }
export interface SessionUser {
  id: string; name: string; phone: string; email?: string; role: string;
  imageUrl?: string | null; shopId?: string; business?: BusinessInfo;
  employee?: { businessEmail?: string; businessPhone?: string; approvalStatus?: "pending" | "approved" | "rejected"; joinRequestId?: string; sellerId?: string | null };
  staffPermissions?: StaffPermission[];
  /** Effective permission + sidebar-menu tick sets (user rule, 2026-12-14). */
  permissions: string[];
  menus: string[];
}

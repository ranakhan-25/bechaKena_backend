import type { Role, StaffPermission } from "../constants/roles";
export interface BusinessInfo { name: string; category: string; ownerName: string; phone: string; location: string; imageUrl?: string | null; videoUrl?: string | null; videoName?: string | null; }
export interface SessionUser {
  id: string; name: string; phone: string; email?: string; role: Role;
  imageUrl?: string | null; shopId?: string; business?: BusinessInfo;
  employee?: { businessEmail?: string; businessPhone?: string; approvalStatus?: "pending" | "approved" | "rejected"; joinRequestId?: string; sellerId?: string | null };
  staffPermissions?: StaffPermission[];
}

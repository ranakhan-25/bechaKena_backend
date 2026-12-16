import type { Business } from "../../database/models/business.model";
import type { Category } from "../../database/models/category.model";
import type { Market } from "../../database/models/market.model";
import type { Product } from "../../database/models/product.model";
import type { SubscriptionPlan } from "../../database/models/subscription-plan.model";
import type { User } from "../../database/models/user.model";

/** Shared response shaping — one place, matches frontend types. */
export const iso = (d: Date | string | null | undefined): string | null =>
  d ? new Date(d).toISOString() : null;
export const createdIso = (m: { get(k: string): unknown }): string =>
  new Date(m.get("createdAt") as Date).toISOString();
export const updatedIso = (m: { get(k: string): unknown }): string | null =>
  iso(m.get("updatedAt") as Date | null);
export const isDeleted = (m: { get(k: string): unknown }): boolean =>
  Boolean(m.get("deletedAt"));

/** Gallery with legacy fallback: old rows only have image_url. */
export const imagesOf = (row: { images?: string[] | null; imageUrl?: string | null }): string[] =>
  row.images?.length ? row.images : row.imageUrl ? [row.imageUrl] : [];
export const coverOf = (row: { images?: string[] | null; imageUrl?: string | null }): string | null =>
  imagesOf(row)[0] ?? null;

/** Offer (2026-12-16): active only inside its date window and
 *  below the মূল্য; effective price is what checkout charges. */
export function offerOf(p: {
  retailPrice: string | number; offerPrice?: string | number | null;
  offerStartsAt?: Date | string | null; offerEndsAt?: Date | string | null;
}) {
  const price = Number(p.retailPrice);
  const offerPrice = p.offerPrice != null ? Number(p.offerPrice) : null;
  const now = Date.now();
  const started = !p.offerStartsAt || new Date(p.offerStartsAt).getTime() <= now;
  const notEnded = !p.offerEndsAt || new Date(p.offerEndsAt).getTime() >= now;
  const active = offerPrice != null && offerPrice > 0 && offerPrice < price && started && notEnded;
  return {
    offerActive: active,
    offerPrice: active ? offerPrice : null,
    offerPercent: active ? Math.round(((price - offerPrice!) / price) * 100) : null,
    offerStartsAt: p.offerStartsAt ? new Date(p.offerStartsAt).toISOString() : null,
    offerEndsAt: p.offerEndsAt ? new Date(p.offerEndsAt).toISOString() : null,
    effectivePrice: active ? offerPrice! : price,
  };
}

export function shapeCategory(c: Category, counts?: { productCount: number; businessCount: number }) {
  return {
    key: c.key, nameBn: c.nameBn, nameEn: c.nameEn,
    description: c.description ?? null, parentKey: c.parentKey ?? null,
    icon: c.icon ?? null, imageUrl: c.imageUrl ?? null,
    order: c.order, isActive: c.isActive,
    status: isDeleted(c) ? "deleted" : c.isActive ? "active" : "inactive",
    productCount: counts?.productCount ?? 0,
    businessCount: counts?.businessCount ?? 0,
  };
}

export function shapeAdminUser(
  u: User, extra?: { businessName?: string | null; permissions?: string[]; menus?: string[] },
) {
  return {
    id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role,
    status: isDeleted(u)
      ? "deleted"
      : u.status === "pending_approval"
        ? "pending"
        : u.status,
    image: u.imageUrl ?? null,
    businessName: extra?.businessName ?? null,
    permissions: extra?.permissions ?? u.permissions ?? undefined,
    menus: extra?.menus ?? u.menus ?? undefined,
    createdAt: createdIso(u), updatedAt: updatedIso(u),
  };
}

export interface ManagedExtra {
  ownerName?: string | null; businessName?: string | null;
  ownerEmail?: string | null; ownerPhone?: string | null;
  businessCount?: number; creatorName?: string | null;
}

export function shapeManagedProduct(p: Product, extra: ManagedExtra = {}) {
  return {
    id: p.id, name: p.name,
    status: isDeleted(p) ? "deleted" : p.status,
    image: p.images?.[0] ?? null, images: p.images ?? [], videoUrl: p.videoUrl ?? null,
    ownerName: extra.ownerName ?? null, businessName: extra.businessName ?? null,
    location: null, retailPrice: Number(p.retailPrice),
    wholesalePrice: Number(p.wholesalePrice), stockQuantity: p.stockQuantity,
    category: p.category, description: p.description,
    ownerEmail: extra.ownerEmail ?? null, ownerPhone: extra.ownerPhone ?? null,
    ...offerOf(p),
    ownerId: p.ownerId ?? null, businessId: p.businessId ?? null,
    creatorId: p.creatorId ?? null, creatorName: extra.creatorName ?? null,
    creatorRole: p.creatorRole ?? null, contactPhone: null,
    createdAt: createdIso(p), updatedAt: updatedIso(p),
  };
}

export function shapeManagedBusiness(b: Business, extra: ManagedExtra = {}) {
  return {
    id: b.id, name: b.name,
    status: isDeleted(b) ? "deleted" : b.status,
    image: coverOf(b), images: imagesOf(b), videoUrl: b.videoUrl ?? null,
    ownerName: b.ownerName, businessName: b.name, location: b.location,
    retailPrice: null, category: b.category, description: null,
    ownerEmail: extra.ownerEmail ?? null, ownerPhone: b.phone,
    ownerId: b.ownerId ?? null, marketId: b.marketId ?? null,
    creatorId: b.creatorId ?? b.ownerId ?? null,
    creatorName: extra.creatorName ?? b.ownerName,
    creatorRole: b.creatorRole ?? null, contactPhone: b.phone,
    createdAt: createdIso(b), updatedAt: updatedIso(b),
  };
}

export function shapeManagedMarket(m: Market, extra: ManagedExtra = {}) {
  return {
    id: m.id, name: m.name,
    status: isDeleted(m) ? "deleted" : m.status,
    requestStatus: m.status, source: m.source,
    image: coverOf(m), images: imagesOf(m), videoUrl: m.videoUrl ?? null,
    ownerName: extra.ownerName ?? null, businessName: extra.businessName ?? null,
    location: m.location, retailPrice: null, category: null,
    description: m.description,
    ownerEmail: extra.ownerEmail ?? null, ownerPhone: extra.ownerPhone ?? null,
    ownerId: m.creatorId ?? null, businessId: m.businessId ?? null,
    businessCount: extra.businessCount ?? 0,
    creatorId: m.creatorId ?? null, creatorName: extra.creatorName ?? null,
    creatorRole: m.creatorRole ?? null, contactPhone: m.contactPhone ?? null,
    createdAt: createdIso(m), updatedAt: updatedIso(m),
  };
}

export function shapeMarketRequest(
  m: Market, extra: { requesterName?: string; businessName?: string },
) {
  return {
    id: m.id,
    requesterId: m.creatorId ?? "",
    requesterName: extra.requesterName ?? "",
    businessId: m.businessId ?? null,
    businessName: extra.businessName,
    name: m.name, location: m.location, description: m.description,
    contactPhone: m.contactPhone ?? "",
    imageUrl: coverOf(m), images: imagesOf(m),
    status: m.status === "suspended" ? "approved" : m.status,
    requestedAt: iso(m.requestedAt) ?? createdIso(m),
    decidedAt: iso(m.decidedAt),
    decidedBy: m.decidedBy ?? null,
  };
}


/** Subscription plan shape (admin list + public packages/landing). */
export function shapeSubscriptionPlan(p: SubscriptionPlan) {
  return {
    id: p.id, nameBn: p.nameBn, nameEn: p.nameEn,
    descriptionBn: p.descriptionBn ?? null,
    descriptionEn: p.descriptionEn ?? null,
    priceBdt: Number(p.priceBdt),
    durationValue: p.durationValue, durationUnit: p.durationUnit,
    featuresBn: p.featuresBn ?? [], featuresEn: p.featuresEn ?? [],
    isActive: p.isActive, isHighlighted: p.isHighlighted,
    showOnPackagesPage: p.showOnPackagesPage,
    showOnLanding: p.showOnLanding,
    order: p.order, creatorId: p.creatorId ?? null,
    createdAt: createdIso(p), updatedAt: updatedIso(p),
    deletedAt: iso(p.get("deletedAt") as Date | null),
  };
}

/** Normalise Bangladeshi mobile to 01XXXXXXXXX; returns null if invalid. */
export function normalisePhone(raw?: string | null): string | null {
  if (!raw) return null;
  let v = raw.replace(/[\s-]/g, "");
  if (v.startsWith("+880")) v = "0" + v.slice(4);
  else if (v.startsWith("880")) v = "0" + v.slice(3);
  return /^01[3-9]\d{8}$/.test(v) ? v : null;
}
export function isEmail(v: string): boolean { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }
export function normaliseEmail(v?: string | null): string { return (v ?? "").trim().toLowerCase(); }

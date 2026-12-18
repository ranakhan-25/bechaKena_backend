import { BadRequestException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { randomUUID } from "crypto";
import { mkdirSync } from "fs";
import { extname, join } from "path";
import { diskStorage } from "multer";
import type { Env } from "../../config/env.schema";

/**
 * Shared multipart upload options for catalog/admin forms.
 * Images JPG/PNG/WebP ≤5MB each; video fields (businessVideo /
 * video) MP4/WebM ≤50MB — enforced server-side (frontend limits
 * are UX only). Files land in UPLOAD_DIR and are served from
 * /uploads by main.ts; production should use object storage.
 */
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const VIDEO_TYPES = ["video/mp4", "video/webm"];
const VIDEO_FIELDS = new Set(["businessVideo", "video"]);

export const catalogUploadOptions = {
  storage: diskStorage({
    destination: (_req: unknown, _file: Express.Multer.File, cb: (e: Error | null, dest: string) => void) => {
      const dir = join(process.cwd(), process.env.UPLOAD_DIR || "uploads");
      mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_req: unknown, file: Express.Multer.File, cb: (e: Error | null, name: string) => void) => {
      cb(null, `${Date.now()}-${randomUUID()}${extname(file.originalname).toLowerCase()}`);
    },
  }),
  limits: { fileSize: 250 * 1024 * 1024, files: 20 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (e: Error | null, ok: boolean) => void) => {
    const isVideo = VIDEO_FIELDS.has(file.fieldname);
    const allowed = isVideo ? VIDEO_TYPES : IMAGE_TYPES;
    if (!allowed.includes(file.mimetype))
      return cb(new BadRequestException(isVideo ? "ভিডিও MP4/WebM হতে হবে" : "ছবি JPG/PNG/WebP হতে হবে"), false);
    cb(null, true);
  },
};

export function assertImageSizes(files: (Express.Multer.File[] | undefined)[]): void {
  for (const list of files)
    for (const f of list ?? [])
      if (f.size > 25 * 1024 * 1024) throw new BadRequestException("ছবি সর্বোচ্চ 25MB হতে পারবে");
}

/** Max images per পণ্য/ব্যবসা/market (user rule, 2026-12-16). */
export const MAX_IMAGES = 10;

/**
 * Collect image files from the plural field (businessImages /
 * images, repeated parts) plus the legacy single field
 * (businessImage / image) so old clients keep working. First
 * file = cover image.
 */
export function collectImageFiles(
  files: object | undefined,
  pluralField: string,
  singularField: string,
): Express.Multer.File[] {
  const record = (files ?? {}) as Record<string, Express.Multer.File[] | undefined>;
  return [...(record[pluralField] ?? []), ...(record[singularField] ?? [])];
}

/** Count + size validation, bn/en message (frontend shows its own too). */
export function assertImages(files: Express.Multer.File[], requiredMessage?: string): void {
  if (requiredMessage && files.length < 1) throw new BadRequestException(requiredMessage);
  if (files.length > MAX_IMAGES)
    throw new BadRequestException(
      `সর্বোচ্চ ${MAX_IMAGES}টি ছবি দেওয়া যাবে / At most ${MAX_IMAGES} images allowed`,
    );
  assertImageSizes([files]);
}

export function uploadedFileUrls(
  config: ConfigService<Env, true>, files: Express.Multer.File[],
): string[] {
  return files.map((f) => uploadedFileUrl(config, f) as string);
}

export function uploadedFileUrl(
  config: ConfigService<Env, true>, file?: Express.Multer.File,
): string | null {
  if (!file) return null;
  const base = config.get("PUBLIC_BASE_URL", { infer: true }).replace(/\/$/, "");
  return `${base}/uploads/${file.filename}`;
}

/**
 * Chat attachment (image/video/voice — one system, user rule
 * 2026-12-16). Type from mimetype, size caps enforced again in
 * the controller per type: image ≤5MB, audio ≤10MB, video ≤50MB.
 */
export const CHAT_ATTACHMENT_TYPES: Record<string, "image" | "video" | "audio"> = {
  "image/jpeg": "image", "image/png": "image", "image/webp": "image", "image/gif": "image",
  "video/mp4": "video", "video/webm": "video", "video/quicktime": "video",
  "audio/webm": "audio", "audio/ogg": "audio", "audio/mpeg": "audio",
  "audio/mp4": "audio", "audio/x-m4a": "audio", "audio/wav": "audio", "audio/x-wav": "audio",
};
export const CHAT_ATTACHMENT_MAX: Record<"image" | "video" | "audio", number> = {
  image: 5 * 1024 * 1024, audio: 10 * 1024 * 1024, video: 50 * 1024 * 1024,
};
export const chatUploadOptions = {
  storage: diskStorage({
    destination: (_req: unknown, _file: Express.Multer.File, cb: (e: Error | null, dest: string) => void) => {
      const dir = join(process.cwd(), process.env.UPLOAD_DIR || "uploads", "messages");
      mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_req: unknown, file: Express.Multer.File, cb: (e: Error | null, name: string) => void) => {
      const ext = extname(file.originalname).toLowerCase()
        || (file.mimetype === "audio/webm" ? ".webm" : "");
      cb(null, `${Date.now()}-${randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (e: Error | null, ok: boolean) => void) => {
    if (!CHAT_ATTACHMENT_TYPES[file.mimetype])
      return cb(new BadRequestException("শুধু ছবি, ভিডিও বা ভয়েস পাঠানো যাবে"), false);
    cb(null, true);
  },
};
export function chatAttachmentUrl(
  config: ConfigService<Env, true>, file: Express.Multer.File,
): string {
  const base = config.get("PUBLIC_BASE_URL", { infer: true }).replace(/\/$/, "");
  return `${base}/uploads/messages/${file.filename}`;
}

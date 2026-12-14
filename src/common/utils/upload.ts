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
  limits: { fileSize: 50 * 1024 * 1024, files: 8 },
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
      if (f.size > 5 * 1024 * 1024) throw new BadRequestException("ছবি সর্বোচ্চ 5MB হতে পারবে");
}

export function uploadedFileUrl(
  config: ConfigService<Env, true>, file?: Express.Multer.File,
): string | null {
  if (!file) return null;
  const base = config.get("PUBLIC_BASE_URL", { infer: true }).replace(/\/$/, "");
  return `${base}/uploads/${file.filename}`;
}

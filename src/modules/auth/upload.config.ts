import { BadRequestException } from "@nestjs/common";
import { randomUUID } from "crypto";
import { mkdirSync } from "fs";
import { extname, join } from "path";
import { diskStorage } from "multer";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const VIDEO_TYPES = ["video/mp4", "video/webm"];
export const uploadDir = () => process.env.UPLOAD_DIR || "uploads";

export const registerUploadOptions = {
  storage: diskStorage({
    destination: (_req: unknown, _file: Express.Multer.File, cb: (e: Error | null, dest: string) => void) => {
      const dir = join(process.cwd(), uploadDir());
      mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_req: unknown, file: Express.Multer.File, cb: (e: Error | null, name: string) => void) => {
      cb(null, `${Date.now()}-${randomUUID()}${extname(file.originalname).toLowerCase()}`);
    },
  }),
  limits: { fileSize: 50 * 1024 * 1024, files: 13 },
  fileFilter: (_req: unknown, file: Express.Multer.File, cb: (e: Error | null, ok: boolean) => void) => {
    const isVideo = file.fieldname === "businessVideo";
    const allowed = isVideo ? VIDEO_TYPES : IMAGE_TYPES;
    if (!allowed.includes(file.mimetype))
      return cb(new BadRequestException(isVideo ? "ভিডিও MP4/WebM হতে হবে" : "ছবি JPG/PNG/WebP হতে হবে"), false);
    cb(null, true);
  },
};

/** Per-field size check (multer limit is the video max). */
export function assertFileSizes(files: { image?: Express.Multer.File[]; businessImages?: Express.Multer.File[]; businessImage?: Express.Multer.File[]; businessVideo?: Express.Multer.File[] }): void {
  for (const f of [...(files.image ?? []), ...(files.businessImages ?? []), ...(files.businessImage ?? [])])
    if (f.size > 5 * 1024 * 1024) throw new BadRequestException("ছবি সর্বোচ্চ 5MB হতে পারবে");
  for (const f of files.businessVideo ?? [])
    if (f.size > 50 * 1024 * 1024) throw new BadRequestException("ভিডিও সর্বোচ্চ 50MB হতে পারবে");
}

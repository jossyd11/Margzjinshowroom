import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { AppError } from "@margzjin/core";
import type { ImageRef } from "@margzjin/shared";

export const uploadsDir = () =>
  path.join(process.env.DATA_DIR ?? path.join(process.cwd(), ".data"), "uploads");

export const modelsDir = () =>
  path.join(process.env.DATA_DIR ?? path.join(process.cwd(), ".data"), "models");

/** Validate type and size, strip EXIF (re-encode), cap width at 1600, make a blur placeholder. */
export async function processUpload(file: File, alt: string, color?: string): Promise<ImageRef> {
  if (!file || file.size === 0) throw new AppError("invalid_input", "Choose an image file");
  if (file.size > 8 * 1024 * 1024) throw new AppError("invalid_input", "Image is larger than 8 MB");
  if (!alt.trim()) throw new AppError("invalid_input", "Alt text is required");
  const buf = Buffer.from(await file.arrayBuffer());
  let meta;
  try { meta = await sharp(buf).metadata(); } catch { throw new AppError("invalid_input", "That file is not a valid image"); }
  if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format))
    throw new AppError("invalid_input", "Only JPEG, PNG or WebP images are allowed");
  const id = randomUUID().slice(0, 8);
  const base = sharp(buf).rotate().resize({ width: 1600, withoutEnlargement: true });
  const out = await base.clone().jpeg({ quality: 82, mozjpeg: true }).toBuffer({ resolveWithObject: true });
  const blur = await base.clone().resize(12).blur().webp({ quality: 40 }).toBuffer();
  await fs.mkdir(uploadsDir(), { recursive: true });
  await fs.writeFile(path.join(uploadsDir(), `${id}.jpg`), out.data);
  return {
    id, path: `uploads/${id}.jpg`, alt: alt.trim(), width: out.info.width, height: out.info.height,
    blur: `data:image/webp;base64,${blur.toString("base64")}`,
    ...(color ? { color } : {}),
  };
}

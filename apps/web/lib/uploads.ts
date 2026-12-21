import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { AppError } from "@margzjin/core";
import type { ImageRef } from "@margzjin/shared";

export const uploadsDir = () =>
  path.join(process.env.DATA_DIR ?? path.join(process.cwd(), ".data"), "uploads");

export const modelsDir = () =>
  path.join(process.env.DATA_DIR ?? path.join(process.cwd(), ".data"), "models");

/** Lazily load sharp so the module is skipped on Netlify's Lambda where native addons aren't available. */
async function getSharp() {
  try {
    const s = await import("sharp");
    return (s.default ?? s) as typeof import("sharp").default;
  } catch {
    return null;
  }
}

/** Validate type and size, strip EXIF (re-encode), cap width at 1600, make a blur placeholder.
 *  When sharp is unavailable (Netlify Lambda), saves the original JPEG/PNG/WebP as-is with a
 *  placeholder blur — uploads still work, they just skip the resize and EXIF strip. */
export async function processUpload(file: File, alt: string, color?: string): Promise<ImageRef> {
  if (!file || file.size === 0) throw new AppError("invalid_input", "Choose an image file");
  if (file.size > 8 * 1024 * 1024) throw new AppError("invalid_input", "Image is larger than 8 MB");
  if (!alt.trim()) throw new AppError("invalid_input", "Alt text is required");

  const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
  if (!ALLOWED_TYPES.includes(file.type))
    throw new AppError("invalid_input", "Only JPEG, PNG or WebP images are allowed");

  const buf = Buffer.from(await file.arrayBuffer());
  const id = randomUUID().slice(0, 8);
  const sharp = await getSharp();

  let outBuf: Buffer;
  let width = 800;
  let height = 800;
  let blurB64 = "";

  if (sharp) {
    // Full pipeline: validate, strip EXIF, resize, make blur placeholder.
    let meta;
    try { meta = await sharp(buf).metadata(); }
    catch { throw new AppError("invalid_input", "That file is not a valid image"); }
    if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format))
      throw new AppError("invalid_input", "Only JPEG, PNG or WebP images are allowed");

    const base = sharp(buf).rotate().resize({ width: 1600, withoutEnlargement: true });
    const out = await base.clone().jpeg({ quality: 82, mozjpeg: true }).toBuffer({ resolveWithObject: true });
    const blur = await base.clone().resize(12).blur().webp({ quality: 40 }).toBuffer();
    outBuf = out.data;
    width = out.info.width;
    height = out.info.height;
    blurB64 = `data:image/webp;base64,${blur.toString("base64")}`;
  } else {
    // Degraded mode: save as-is (no EXIF strip, no resize).
    // This path is hit on Netlify preview only; production should run on a Node server with sharp.
    outBuf = buf;
    // Basic dimension sniff from JPEG/PNG headers (best-effort).
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      // JPEG: scan for SOF marker
      for (let i = 2; i < buf.length - 8;) {
        if (buf[i] !== 0xff) break;
        const marker = buf[i + 1]!;
        const len = (buf[i + 2]! << 8) | buf[i + 3]!;
        if ((marker >= 0xc0 && marker <= 0xc3) || marker === 0xc9) {
          height = (buf[i + 5]! << 8) | buf[i + 6]!;
          width  = (buf[i + 7]! << 8) | buf[i + 8]!;
          break;
        }
        i += 2 + len;
      }
    } else if (buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
      // PNG: bytes 16-23 are width + height
      width  = (buf[16]! << 24) | (buf[17]! << 16) | (buf[18]! << 8) | buf[19]!;
      height = (buf[20]! << 24) | (buf[21]! << 16) | (buf[22]! << 8) | buf[23]!;
    }
    // No blur placeholder in degraded mode.
    blurB64 = "";
  }

  await fs.mkdir(uploadsDir(), { recursive: true });
  await fs.writeFile(path.join(uploadsDir(), `${id}.jpg`), outBuf);

  return {
    id,
    path: `uploads/${id}.jpg`,
    alt: alt.trim(),
    width,
    height,
    ...(blurB64 ? { blur: blurB64 } : {}),
    ...(color ? { color } : {}),
  };
}

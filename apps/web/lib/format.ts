import type { ImageRef } from "@margzjin/shared";
export const imageUrl = (img: Pick<ImageRef, "path">) =>
  `${process.env.NEXT_PUBLIC_IMAGE_BASE_URL ?? ""}/${img.path}`;
export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });

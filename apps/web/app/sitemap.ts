import type { MetadataRoute } from "next";
import { getStore, siteUrl } from "@/lib/server";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const ps = (await (await getStore()).listProducts()).filter((p) => p.status === "published" || p.status === "preorder");
  return [{ url: siteUrl() }, { url: `${siteUrl()}/shop` }, ...ps.map((p) => ({ url: `${siteUrl()}/product/${p.slug}`, lastModified: p.updatedAt }))];
}

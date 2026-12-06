import type { Product, Coupon, Variant, ImageRef } from "@margzjin/shared";
import { BLUR } from "./seed-blur";

// PLACEHOLDER prices and stock: set real values in /admin before launch.
const SIZES = ["S", "M", "L", "XL"];
const NOW = "2026-12-05T00:00:00.000Z";

const img = (id: string, file: string, alt: string, color?: string, w = 1024, h = 1024): ImageRef =>
  ({ id, path: `products/${file}`, alt, width: w, height: h, blur: BLUR[id], ...(color ? { color } : {}) });

const showroom = img("showroom", "showroom.jpg", "MARGZJIN fleece joggers hanging on a rack in the showroom, in grey, olive, camel, pink tie-dye and more", undefined, 1200, 1600);

function variants(colors: string[], price: number, salePrice?: number, saleEndsAt?: string): Variant[] {
  const out: Variant[] = [];
  for (const color of colors) for (const size of SIZES) {
    out.push({
      sku: `${color.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4)}-${size}`, size, color, stock: 12, price,
      ...(salePrice ? { salePrice, saleEndsAt } : {}),
    });
  }
  return out;
}

export function seedProducts(): Product[] {
  const jogger: Product = {
    id: "relaxed-fleece-jogger", slug: "relaxed-fleece-jogger", name: "Relaxed Fleece Jogger",
    description: "Heavyweight brushed fleece with a relaxed, straight leg and open hem. Elastic waistband with a flat drawcord and slanted side pockets. Matte, soft and warm.",
    category: "Joggers", status: "published", fit: "relaxed", pattern: "jogger-v1",
    details: ["Brushed fleece lining", "Elastic waist with drawcord", "Slanted side pockets", "Relaxed straight leg, open hem", "Machine wash cold, do not tumble dry hot"],
    mainImage: img("olive", "jogger-olive.jpg", "Olive green relaxed fleece jogger, front view", "Olive"),
    gallery: [
      img("grey", "jogger-grey.jpg", "Grey relaxed fleece jogger with black drawcord, front view", "Grey"),
      img("camel", "jogger-camel.jpg", "Camel brown relaxed fleece jogger, front view", "Camel"),
      showroom,
    ],
    colorImages: { Olive: ["olive"], Grey: ["grey"], Camel: ["camel"] },
    colorHex: { Olive: "#6b7345", Grey: "#a5aaa5", Camel: "#9a6a2a" },
    variants: variants(["Olive", "Grey", "Camel"], 2500000, 2000000, "2027-01-31T23:59:59.000Z"),
    models: [{
      id: "placeholder", glbPath: "models/placeholder-jogger.glb", sizeBytes: 3532, triangles: 36, cameraOrbit: "25deg 75deg 105%", autoRotate: true,
      poster: img("olive", "jogger-olive.jpg", "Olive relaxed fleece jogger", "Olive"), hotspots: [{ label: "Waistband", position: "0m 0.5m 0.17m", normal: "0 0 1" }],
      variantNames: ["Olive", "Grey", "Camel"], variantMap: { Olive: "Olive", Grey: "Grey", Camel: "Camel" }, styleModels: [], placeholder: true,
    }], createdAt: NOW, updatedAt: NOW,
  };
  const tiedye: Product = {
    id: "tie-dye-fleece-jogger", slug: "tie-dye-fleece-jogger", name: "Tie-Dye Fleece Jogger",
    description: "Our relaxed fleece jogger in a hand-dyed pink tie-dye. Every pair is slightly different. Pre-order now, ships on the date shown.",
    category: "Joggers", status: "preorder", fit: "relaxed", pattern: "jogger-v1",
    details: ["Brushed fleece lining", "Elastic waist", "Slanted side pockets", "Each pair's pattern is unique"],
    mainImage: img("pink", "jogger-pink-tiedye.jpg", "Pink tie-dye relaxed fleece jogger, front view", "Pink Tie-Dye"),
    gallery: [showroom],
    colorImages: { "Pink Tie-Dye": ["pink"] }, colorHex: { "Pink Tie-Dye": "#e0568a" },
    variants: variants(["Pink Tie-Dye"], 2800000),
    preorder: { cap: 30, sold: 0, shipDate: "2027-01-20T00:00:00.000Z", policy: "Pre-orders ship on the date shown. If we are delayed we will email you, and you can cancel for a full refund." },
    models: [], createdAt: NOW, updatedAt: NOW,
  };
  return [jogger, tiedye];
}

export function seedCoupons(): Coupon[] {
  return [{ code: "WELCOME10", percent: 10, minSubtotal: 1000000, active: true, used: 0, maxUses: 1000 }];
}

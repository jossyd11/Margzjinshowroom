/**
 * Writes a seeded store.json into apps/web/public/_data/ so Netlify preview
 * builds have catalog data from the first request (no cold-start write needed).
 *
 * On Netlify, DATA_DIR is set to /tmp which is ephemeral.  This file is served
 * as a static asset and copied into DATA_DIR by the app on first boot (see
 * packages/core/src/file-store.ts – the FileStore seeds itself when the file is
 * missing, so this script isn't strictly required, but it makes the preview
 * faster and reproducible).
 *
 * Usage:  node scripts/seed-preview.mjs
 */
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dir = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// Load compiled shared / core output via require so this script works without tsx/ts-node.
// We import the TypeScript source directly because the monorepo is not separately compiled.
// Use a small inline version of the seed data instead.

const SIZES = ["S", "M", "L", "XL"];
const NOW = new Date().toISOString();
const BLUR = {
  olive:  "data:image/webp;base64,UklGRkIAAABXRUJQVlA4IDYAAADQAQCdASoMAAwAA4BaJZQAAn/fsvl2AAD+91wX3edlDVXHiooEjQvB+WG0FXri2HcQPPogAAA=",
  grey:   "data:image/webp;base64,UklGRj4AAABXRUJQVlA4IDIAAACwAQCdASoMAAwAA4BaJZAAAlxFDluwAP73OYJwFskffOVXBEqsFdahr23/h+9owYyAAA==",
  camel:  "data:image/webp;base64,UklGRkQAAABXRUJQVlA4IDgAAADwAQCdASoMAAwAA4BaJQBOgCNC2CPShAAA/vZoFMfIE0CH79+VWaHganGIpSkQi/4c4q2/CQAAAA==",
  pink:   "data:image/webp;base64,UklGRkYAAABXRUJQVlA4IDoAAACQAQCdASoMAAwAA4BaJZQAAm0a/rwAAP78b34V4lRQCUhbVQ/x8JZGR2nO3AJd3HFoAAAA=",
  showroom: "data:image/webp;base64,UklGRjoAAABXRUJQVlA4IC4AAAAQAgCdASoMABAAA4BaJZQAAm0A/sWwAAD++bNE6Q7GzlWqeZB0UJsSmIAAAA==",
};
const img = (id, file, alt, color, w = 1024, h = 1024) => ({
  id, path: `products/${file}`, alt, width: w, height: h, blur: BLUR[id] ?? "",
  ...(color ? { color } : {}),
});
const variants = (colors, price, salePrice, saleEndsAt) =>
  colors.flatMap(color =>
    SIZES.map(size => ({
      sku: `${color.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4)}-${size}`,
      size, color, stock: 12, price,
      ...(salePrice != null ? { salePrice, saleEndsAt } : {}),
    }))
  );

const showroom = img("showroom", "showroom.jpg",
  "MARGZJIN fleece joggers hanging on a rack in the showroom", undefined, 1200, 1600);

const jogger = {
  id: "relaxed-fleece-jogger", slug: "relaxed-fleece-jogger",
  name: "Relaxed Fleece Jogger",
  description: "Heavyweight brushed fleece with a relaxed, straight leg and open hem. Elastic waistband with a flat drawcord and slanted side pockets. Matte, soft and warm.",
  category: "Joggers", status: "published", fit: "relaxed", pattern: "jogger-v1",
  details: ["Brushed fleece lining", "Elastic waist with drawcord", "Slanted side pockets", "Relaxed straight leg, open hem", "Machine wash cold, do not tumble dry hot"],
  mainImage: img("olive", "jogger-olive.jpg", "Olive green relaxed fleece jogger, front view", "Olive"),
  gallery: [
    img("grey",  "jogger-grey.jpg",  "Grey relaxed fleece jogger with black drawcord, front view", "Grey"),
    img("camel", "jogger-camel.jpg", "Camel brown relaxed fleece jogger, front view", "Camel"),
    showroom,
  ],
  colorImages: { Olive: ["olive"], Grey: ["grey"], Camel: ["camel"] },
  colorHex:    { Olive: "#6b7345",  Grey: "#a5aaa5", Camel: "#9a6a2a" },
  models: [{
    id: "placeholder",
    glbPath: "models/placeholder-jogger.glb",
    sizeBytes: 3520, triangles: 36,
    cameraOrbit: "25deg 75deg 105%", autoRotate: true,
    poster: img("olive", "jogger-olive.jpg", "Olive relaxed fleece jogger", "Olive"),
    hotspots: [{ label: "Waistband", position: "0m 0.5m 0.17m", normal: "0 0 1" }],
    variantNames: ["Olive", "Grey", "Camel"],
    variantMap: { Olive: "Olive", Grey: "Grey", Camel: "Camel" },
    styleModels: [], placeholder: true,
  }],
  variants: variants(["Olive", "Grey", "Camel"], 2500000, 2000000, "2027-12-31T23:59:59.000Z"),
  createdAt: NOW, updatedAt: NOW,
};

const tiedye = {
  id: "tie-dye-fleece-jogger", slug: "tie-dye-fleece-jogger",
  name: "Tie-Dye Fleece Jogger",
  description: "Our relaxed fleece jogger in a hand-dyed pink tie-dye. Every pair is slightly different. Pre-order now, ships on the date shown.",
  category: "Joggers", status: "preorder", fit: "relaxed", pattern: "jogger-v1",
  details: ["Brushed fleece lining", "Elastic waist", "Slanted side pockets", "Each pair's pattern is unique"],
  mainImage: img("pink", "jogger-pink-tiedye.jpg", "Pink tie-dye relaxed fleece jogger, front view", "Pink Tie-Dye"),
  gallery: [showroom],
  colorImages: { "Pink Tie-Dye": ["pink"] },
  colorHex:    { "Pink Tie-Dye": "#e0568a" },
  models: [],
  variants: variants(["Pink Tie-Dye"], 2800000),
  preorder: { cap: 30, sold: 0, shipDate: "2027-03-01T00:00:00.000Z",
    policy: "Pre-orders ship on the date shown. If we are delayed we will email you, and you can cancel for a full refund." },
  createdAt: NOW, updatedAt: NOW,
};

// Default delivery fees in kobo (₦2,500 Lagos, ₦3,500 SW, ₦4,500 rest).
const NIGERIA_STATES = [
  "Abia","Adamawa","Akwa Ibom","Anambra","Bauchi","Bayelsa","Benue","Borno","Cross River","Delta","Ebonyi","Edo",
  "Ekiti","Enugu","FCT","Gombe","Imo","Jigawa","Kaduna","Kano","Katsina","Kebbi","Kogi","Kwara","Lagos","Nasarawa",
  "Niger","Ogun","Ondo","Osun","Oyo","Plateau","Rivers","Sokoto","Taraba","Yobe","Zamfara",
];
const deliveryFees = {};
for (const s of NIGERIA_STATES) deliveryFees[s] = 450000;
for (const s of ["Lagos"])                                              deliveryFees[s] = 250000;
for (const s of ["Ogun","Oyo","Osun","Ondo","Ekiti","Edo","FCT","Rivers"]) deliveryFees[s] = 350000;

const data = {
  products: [jogger, tiedye],
  orders: [], coupons: [{ code: "WELCOME10", percent: 10, minSubtotal: 1000000, active: true, used: 0, maxUses: 1000 }],
  subscribers: [], audit: [], movements: [],
  deliveryFees, drops: [], dropNotify: [], flags: { preorders: true, drops: true },
  users: [], addresses: [],
};

const outDir = join(__dir, "../apps/web/public/_data");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "store.json"), JSON.stringify(data, null, 1));
console.log("seed-preview: wrote", join(outDir, "store.json"),
  `(${jogger.variants.length + tiedye.variants.length} variants)`);

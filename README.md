# MARGZJIN

Storefront for a Nigerian clothing brand (joggers, track suits, hoodies, hats). Next.js + Firebase, with Remita payments behind a provider interface.
The plan is in [`MARGZJIN — Kiro Build Blueprint…md`](./MARGZJIN%20—%20Kiro%20Build%20Blueprint,%20.env%20Reference%20&%20Production%20Guide.md).

## Run it locally (no accounts needed)

```bash
npm install
cp .env.example apps/web/.env.local     # optional; defaults work
npm run dev                              # http://localhost:3000
```

Defaults: a local JSON store (`apps/web/.data/`, seeded with a jogger, a pre-order and coupon `WELCOME10`), built-in email/password accounts, and a **mock payment gateway** that imitates Remita's RRR flow.
Sign up with `admin@margzjin.test` to get an admin account (that email is the dev bootstrap admin; set `ADMIN_BOOTSTRAP_EMAIL` to change it).

Try it: add a jogger to the cart, check out, press "Pay successfully" on the mock page, then open `/admin/orders`.

## What is built

| Area | Status |
| --- | --- |
| Catalog, variants, sale price/discount tag/slash, size guide, SEO, sitemap, Product JSON-LD | Done |
| Image manager (upload, EXIF strip, resize, blur placeholder, set main, reorder, color, delete) | Done (stored on local disk; see Gaps) |
| Cart, coupons, State → LGA (all 774) address form, delivery fee by state, server-side totals | Done |
| Accounts: sign up/in, profile, saved addresses, order history, delete my data, admin role | Done (local mode, plus Firebase Auth mode) |
| Orders: state machine, tracking, packing slip, audit log, emails (Resend), refund workflow | Done |
| Pre-orders: cap, ship date, separate pool, policy at checkout | Done |
| Limited drops: server-time countdown, units left, per-customer limit, stock hold with release, notify-me | Done |
| 3D showcase: tap-to-load model-viewer, color variants, hotspots, poster capture, GLB validation, fallbacks | Done (placeholder model only) |
| Newsletter with consent, unsubscribe link, Brevo sync | Done |
| GA4/Meta/TikTok events behind a cookie notice | Done (needs your IDs) |
| Rate limits, error reporting with redaction, kill switches, health endpoint, daily Firestore backup | Done |
| Remita (and any gateway) | Adapter written, **not confirmed**; the mock gateway is used |

## Layout

| Path | What |
| --- | --- |
| `apps/web` | Storefront, cart, checkout, account, order tracking, `/admin`, API routes |
| `packages/shared` | Zod schemas, money (kobo), pricing, order state machine, Nigeria states and LGAs |
| `packages/core` | Server logic: orders, payments, drops, accounts, newsletter, GLB validation, stores (file + Firestore), providers |
| `functions` | Cloud Functions 2nd gen: `createOrderAndPay`, `confirmPaymentCall`, `reconcilePendingJob`, `backupFirestoreJob` |
| `firebase` | Firestore, Realtime Database and Storage rules, indexes |
| `tests` | `rules/` (emulator) and `e2e/` (Playwright, mobile viewport) |
| `scripts` | Smoke test, secret scan, first-admin script, placeholder GLB generator, image prep |
| `docs` | Analytics, BigQuery, backups, monitoring |

## Commands

```bash
npm test                # unit tests (shared + core on the local file store)
npm run typecheck       # all workspaces
npm run build           # Next.js production build
npm run test:emulator   # core suite on the Firestore + Auth emulators, and security rules tests (Java 21+)
npm run test:e2e        # Playwright: purchase, accounts, admin, drops, 3D (needs `npx playwright install chromium`, and `npm run build` first)
npm run check:secrets   # scan tracked files for .env files and key-looking strings
npm run build -w functions
```

## Modes

| Setting | Local default | Production |
| --- | --- | --- |
| `STORE` | `file` (JSON on disk, one instance) | `firestore` |
| `AUTH_MODE` | `local` | `firebase` (then run `scripts/grant-admin.mjs` once) |
| `PAYMENT_PROVIDER` | `mock` (refused when `NEXT_PUBLIC_APP_ENV=production`) | `remita` |

`NEXT_PUBLIC_*` variables are fixed at **build time** (set them in the build environment of each deployment, not just at runtime). Required in production: `SESSION_SECRET`, `CRON_SHARED_SECRET`, and the Firebase and Remita variables in `.env.example`.

## How payment safety works

1. `createOrder` accepts only ids, quantities, address and coupon code (a strict schema rejects a `total` field) and recomputes every price, discount, delivery fee and total from the database.
2. `startPayment` stores an attempt with a unique reference, asks the gateway for an RRR, and returns the hosted checkout URL.
3. The return page only triggers `POST /api/payments/confirm`. The **server** queries the gateway and marks the order `paid` only if the status is successful and the gateway's reference and amount equal what we stored. Stock and the coupon change in one transaction, once.
4. Repeat confirmations return `already_paid`. A second successful attempt on a paid order is flagged `duplicate_payment`. A mismatch leaves the order `pending` and flagged.
5. Drops reserve units inside the order-creation transaction, so the last unit cannot be sold twice. A hold that expires is released only after a final gateway check, and a late payment re-takes the units if they are still free, otherwise the order is flagged `stock_shortage`.
6. `POST /api/cron/reconcile` (Bearer `CRON_SHARED_SECRET`) or the scheduled function re-checks pending orders, releases expired holds, emails drop notify lists, and cancels unpaid orders after 24 h.

## Payment gateway (deferred)

`packages/core/src/remita-signing.ts` and `remita-provider.ts` follow the SHA-512 pattern from the blueprint, but every formula, endpoint path, the amount unit and the success codes are marked `TODO(confirm-with-remita)`. When you are ready: confirm them against Remita's docs and demo environment, add Remita's published signing examples to the tests, set `PAYMENT_PROVIDER=remita` and the `REMITA_*` variables. The OPay adapter (spec 11) is not started.

## Gaps and things only you can supply

- **3D model:** the model on the Relaxed Fleece Jogger is a generated blocky placeholder (flagged in the UI). The real jogger-on-a-figure GLB needs to be modelled and uploaded in `/admin/products/<id>/models`. Any GLB must be under 15 MB and 150k triangles, pass the Khronos validator, and use `KHR_materials_variants` names equal to the color names. USDZ for iPhone AR is supported in data but there is no upload field yet. Draco/Meshopt decoders are not self-hosted yet.
- **Images and models on disk:** admin uploads are written to `DATA_DIR`. On Vercel or Cloud Functions you need Firebase Storage (rules are ready; the upload code is not).
- **Content:** prices, stock, delivery fees, size chart measurements, policy pages and product photography are placeholders. Have a lawyer review the policy pages (NDPA).
- **Firebase Auth mode** is verified against the Auth emulator and the account forms are built, but Google sign-in and App Check were not exercised against a real project.
- **Sentry:** a lightweight server/functions reporter, not the full browser SDK.
- **Not started:** OPay, abandoned-cart recovery, back-in-stock alerts, reviews, logistics aggregator.

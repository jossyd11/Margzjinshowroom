# MARGZJIN — Kiro Build Blueprint, .env Reference & Production Guide

A storefront for a clothing brand (joggers, track suits, short joggers, hoodies, hats). Built with Next.js + Firebase + Remita, driven spec-by-spec through Kiro.

## 1. Locked decisions

| Area | Decision |
| --- | --- |
| Name | MARGZJIN |
| Market | Nigeria, nationwide shipping; currency NGN, stored in kobo (integers) |
| Payments | Remita first (RRR-based checkout), behind a `PaymentProvider` interface so OPay or another gateway can be added later |
| Accounts | Firebase Auth; guest checkout allowed, account creation offered after purchase |
| Catalog, orders, users | Firestore |
| Live counters (drop stock, drop state) | Firebase Realtime Database |
| Server logic | Cloud Functions 2nd gen (TypeScript) |
| Frontend | Next.js (App Router) + TypeScript + Tailwind, server-rendered product pages |
| Features | Price tag, discount tag, price slash, pre-orders, limited drops with countdown, newsletter, admin console |
| Analytics | GA4 + Firestore→BigQuery export + Looker Studio |
| Addresses | Structured form (State → LGA, landmark, phone); Google Places only as a later optional layer |
| 3D showcase | GLB models shown with the model-viewer component, loaded only on tap, with the image gallery as fallback (spec 12); first asset: the jogger on a human figure with color variants |

## 2. Repository layout

```
margzjin/
├─ .kiro/
│  ├─ steering/   product.md, tech.md, structure.md, security.md
│  ├─ specs/      01-foundation … 10-launch-hardening (each: requirements.md, design.md, tasks.md)
│  └─ hooks/
├─ apps/web/            Next.js storefront + admin routes (/admin)
├─ functions/           Cloud Functions (payments, orders, drops, newsletter, jobs)
├─ packages/shared/     Zod schemas, types, money + pricing utils, order state machine
├─ firebase/            firestore.rules, database.rules.json, storage.rules, indexes
├─ tests/               rules tests (emulator), e2e (Playwright)
├─ .env.example
└─ .github/workflows/   ci.yml, deploy-staging.yml, deploy-prod.yml
```

Shared pricing, discount and stock logic lives in `packages/shared` so the frontend display and the server calculation can never drift apart.

## 3. The .env reference

Three rules before the list:

1. Anything prefixed `NEXT_PUBLIC_` is shipped to every browser. Never put a secret there.
2. Secrets for Cloud Functions go into Firebase's secret store (`firebase functions:secrets:set NAME`), not into a committed file. Local emulator values go in `functions/.env.local` (git-ignored).
3. Use three Firebase projects (dev, staging, prod) with their own keys. Remita **demo** credentials everywhere except prod.

### 3.1 `.env.example`

```bash
# --------- App ---------
NEXT_PUBLIC_APP_NAME=MARGZJIN
NEXT_PUBLIC_APP_ENV=development            # development | staging | production
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_DEFAULT_CURRENCY=NGN
NEXT_PUBLIC_SUPPORT_EMAIL=support@yourdomain.com
NEXT_PUBLIC_WHATSAPP_NUMBER=234XXXXXXXXXX  # international format, no +

# --------- Firebase (web config, public) ---------
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=
NEXT_PUBLIC_FIREBASE_DATABASE_URL=         # Realtime Database URL
NEXT_PUBLIC_APPCHECK_RECAPTCHA_SITE_KEY=   # Firebase App Check

# --------- Analytics / pixels (public) ---------
NEXT_PUBLIC_GA_MEASUREMENT_ID=
NEXT_PUBLIC_META_PIXEL_ID=
NEXT_PUBLIC_TIKTOK_PIXEL_ID=
NEXT_PUBLIC_SENTRY_DSN=

# --------- Remita (SERVER-ONLY, Cloud Functions secrets) ---------
# Checkout is Remita's hosted page, so no payment key is needed in the browser.
PAYMENT_PROVIDER=remita                    # remita now; opay later, same interface
REMITA_ENV=demo                            # demo | live
REMITA_API_BASE_URL=                       # API host for your environment, from Remita's docs
REMITA_CHECKOUT_BASE_URL=https://remitademo.net   # live: https://login.remita.net
REMITA_MERCHANT_ID=
REMITA_SERVICE_TYPE_ID=
REMITA_API_KEY=                            # signs RRR generation and status checks
REMITA_API_TOKEN=                          # only if your Remita product requires it
REMITA_RETURN_URL=http://localhost:3000/checkout/return
REMITA_NOTIFICATION_URL=                   # only if Remita enables server notifications on your account

# --------- Other SERVER-ONLY secrets ---------
RESEND_API_KEY=                            # transactional email (or SENDGRID/BREVO)
EMAIL_FROM="MARGZJIN <orders@yourdomain.com>"
BREVO_API_KEY=                             # newsletter sync (or MAILCHIMP_*)
BREVO_NEWSLETTER_LIST_ID=
SENTRY_AUTH_TOKEN=                         # source-map upload in CI only
TURNSTILE_SECRET_KEY=                      # only if using Cloudflare Turnstile
ADMIN_BOOTSTRAP_EMAIL=                     # first admin, used once by a script
CRON_SHARED_SECRET=                        # protects scheduled/HTTP maintenance endpoints
ALLOWED_ORIGINS=http://localhost:3000
CART_HOLD_MINUTES=10
PENDING_ORDER_RECONCILE_MINUTES=10

# --------- Later / optional ---------
# OPAY_BASE_URL=                           # second gateway, spec 11
# OPAY_MERCHANT_ID=
# OPAY_PUBLIC_KEY=
# OPAY_SECRET_KEY=
# NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=         # only if you add Places Autocomplete; restrict by domain + API
# LOGISTICS_API_KEY=                       # courier/aggregator integration
```

### 3.2 What each group is, where to get it

| Variable group | Where it comes from | Notes |
| --- | --- | --- |
| Firebase web config | Firebase Console → Project settings → Your apps | Public by design; protection comes from security rules and App Check, not secrecy |
| Realtime DB URL | Firebase Console → Realtime Database | Different per project |
| Remita credentials | Remita merchant onboarding and dashboard (merchant ID, service type ID, API key) | All server-side. Demo credentials for dev and staging, live only in prod. Confirm the exact signing formulas and API hosts against Remita's current docs |
| Resend/Brevo keys | Provider dashboards | Verify your sending domain first (SPF, DKIM, DMARC) |
| Sentry DSN/token | Sentry project settings | DSN is public; auth token is CI-only |
| App Check site key | Firebase App Check → reCAPTCHA provider | Enforce only after the app is sending valid tokens |
| Firebase Admin credentials | Not an env var | On Cloud Functions it uses default credentials. In CI, use a deploy service account or Workload Identity, never a JSON key committed to the repo |

## 4. How to drive Kiro

Kiro works best spec-first: you describe a feature, it produces `requirements.md` (acceptance criteria), `design.md` (architecture), and `tasks.md` (ordered, trackable steps), then executes the tasks. Project-wide context goes in steering files so every spec starts from the same rules. Check Kiro's current docs for exact file locations if they differ from the layout below.

**Working method (do this in order):**

1. Create the repo and the four steering files (section 5).
2. Start one spec per module (section 7), in order. Do not start spec N+1 until spec N's tests pass.
3. Review every `requirements.md` and `design.md` before letting Kiro generate code. This is where you catch wrong assumptions cheaply.
4. Keep each spec small. Large specs produce vague tasks.
5. Add hooks: run lint and unit tests on save; run the Firestore-rules emulator tests whenever `firestore.rules` changes.
6. Commit after each completed task group. Never let Kiro touch production config or live keys.

## 5. Steering files (paste these into `.kiro/steering/`)

**product.md**

```markdown
# MARGZJIN — Product
MARGZJIN is a Nigerian fashion brand storefront selling joggers, track suits,
short joggers, hoodies and head hats. Goal: convert mobile visitors (Instagram,
TikTok, X) into paid orders. Nationwide delivery in Nigeria. Currency NGN.
Core features: product catalog with variants, price/discount tag/price slash,
customer accounts, cart + checkout with Remita, pre-orders, limited drops with
countdown, newsletter, admin console. Mobile-first. Fast on weak networks.
```

**tech.md**

```markdown
# Tech rules
- TypeScript strict everywhere. Zod validation on every function input.
- Next.js App Router, Tailwind. Product pages are server-rendered/ISR for SEO.
- Firestore = catalog/orders/users/coupons/subscribers. Realtime DB = live drop
  counters only. Cloud Functions 2nd gen for all trusted logic.
- Money: integers in kobo internally. Convert to the gateway's unit only inside
  the payment adapter. Never floats.
- Prices and totals are ALWAYS recomputed server-side from the database.
  Never trust amounts from the client.
- Orders copy (snapshot) name, price, discount into each line item at purchase.
- Order status changes go through one state machine in packages/shared.
- All payments go through the PaymentProvider interface (createCheckout,
  queryStatus, verifyNotification, refund). Remita is the first adapter.
- Payment confirmation happens only through a server-side status check (by RRR
  or order id) that matches the order reference and amount. Handlers are
  idempotent, keyed by order reference. A scheduled job reconciles pending
  payments.
- Secrets only via Firebase secrets / env. No secrets in client code or git.
- Every pricing/stock/discount function has unit tests.
```

**structure.md**

```markdown
# Structure
apps/web (storefront + /admin), functions/, packages/shared (schemas, money,
pricing, order-state-machine), firebase/ (rules + indexes), tests/.
Shared logic lives in packages/shared and is imported by both web and functions.
Name files in kebab-case, components in PascalCase.
```

**security.md**

```markdown
# Security
- Customers read published products and only their own orders/profile/addresses.
- Only Cloud Functions write payment status, stock, and order totals.
- Admin = Firebase custom claim admin:true, enforced in rules AND functions.
- Rules changes require emulator tests. Enable App Check. Rate-limit signup,
  coupon, newsletter and checkout endpoints.
- Never mark an order paid from the return page or the browser. Only a
  server-side Remita status check that matches the order reference and amount
  can do that. Redact keys and hashes from logs.
```

## 6. Master prompt for Kiro (paste into the first spec)

```text
Build MARGZJIN, an e-commerce storefront for a Nigerian clothing brand selling
joggers, track suits, short joggers, hoodies and head hats. Follow the steering
files. Stack: Next.js (App Router, TypeScript, Tailwind), Firebase (Auth,
Firestore, Realtime Database, Storage, Cloud Functions 2nd gen). Payments use
Remita first, behind a PaymentProvider interface so OPay can be added later.

Customers can: browse and filter products; view product pages with a gallery,
variants (size/color) with per-variant stock, price, discount tag (percent off)
and a slashed original price; add to cart; check out as guest or account holder;
pay with Remita; see order history and tracking; save addresses; subscribe to
the newsletter; buy pre-order items; buy from limited drops with a server-timed
countdown and per-customer limits.

Admins can: create/edit/publish/unpublish products and variants; set price,
sale price and sale schedule; manage stock; manage pre-orders and drops;
manage orders and statuses with tracking info; manage coupons and delivery
fees by state; view customers, subscribers and basic analytics; see an audit log.

Hard rules: money in kobo; server-side price recomputation; payment confirmed
only by a server-side status check; idempotent handlers; order state machine;
transactional stock decrement; Firestore + RTDB security rules with emulator
tests; mobile-first and fast on slow networks.
Produce requirements (EARS acceptance criteria), design, and tasks for each
module, one spec at a time, starting with 01-foundation.
```

## 7. Spec sequence (one Kiro spec each)

| # | Spec | Scope | Done when |
| --- | --- | --- | --- |
| 01 | foundation | Monorepo, TS config, lint, CI, Firebase emulators, env handling, shared money/Zod utils | CI green; emulators start; `.env.example` complete |
| 02 | auth-and-roles | Sign up/login, Google sign-in, profile, admin custom claim script, route guards | Admin routes blocked for non-admins in rules and UI |
| 03 | catalog-and-admin-products | Products, variants, categories, main image + ordered gallery with an image manager and processing pipeline, status model, price/sale/discount tag/slash UI | Admin can publish a product with a main image, gallery, discount tag and slashed price that renders correctly |
| 04 | storefront | Home, listing with filters/search/sort, product cards and gallery (main image + thumbnails, zoom, color switching), product page (SSR/ISR), SEO and structured data | Lighthouse mobile performance and SEO targets met |
| 05 | cart-checkout-addresses | Persistent cart, coupons, State→LGA address form, delivery fee by zone, order creation (`pending`) | Server recomputes totals; tampered client totals rejected |
| 06 | remita-payments | PaymentProvider interface, Remita adapter (generate RRR, redirect, return page, status check by RRR/order ID), payment attempts, reconciliation job, refund workflow | Duplicate confirmations harmless; stuck orders auto-reconciled; amount mismatch flagged |
| 07 | orders-and-fulfilment | State machine, tracking info, emails, customer order history, packing slips | Every status change logged and emailed correctly |
| 08 | preorders | Pre-order products, caps, ship date, separate stock pool | Cap enforced under concurrent purchases |
| 09 | limited-drops | Drop pages, server-time countdown, RTDB counters, per-user limits, hold timer, notify-me | Last unit cannot be oversold in a load test |
| 10 | newsletter-analytics-hardening | Subscribe + consent, provider sync, GA4/pixels events, BigQuery export, App Check, rate limits, Sentry | Funnel events visible; abuse tests pass |
| 11 | second-gateway (later, optional) | OPay adapter behind the same interface, per-gateway endpoints and reconciliation, duplicate-payment flag | An order accepts attempts from either gateway and a double payment is flagged for refund |
| 12 | 3d-showcase (after storefront; can follow launch) | GLB upload and validation, poster capture, model-viewer on the product page (tap to load), color variants from material variants (jogger on a human figure first), hotspots, AR on supported devices, fallback to the gallery, analytics events | A product with a 3D model loads it only on tap, falls back to the gallery on failure, and stays within the size and performance budget on a throttled mobile profile |

**Example EARS-style acceptance criteria to seed spec 06:**

- WHEN a customer returns from Remita or the reconcile job runs, THE SYSTEM SHALL query the payment status by RRR or order ID, confirm the status is successful and the amount equals the stored order total, mark the order `paid`, and decrement stock exactly once.
- WHEN the same confirmation runs again, THE SYSTEM SHALL leave the order unchanged and return success.
- IF the status check fails, the amount differs, or the reference does not match, THEN THE SYSTEM SHALL leave the order `pending` and flag it for review.
- WHEN an order stays `pending` longer than the reconcile window, THE SYSTEM SHALL query Remita and update it to `paid` or `failed`.
- WHEN a second payment attempt succeeds on an order that is already paid, THE SYSTEM SHALL flag the duplicate for refund.

## 8. Key design rules to keep Kiro honest

**Pricing.** Per variant: `price`, optional `salePrice`, `saleStartsAt`, `saleEndsAt`. Discount percent is derived: `round((price − salePrice) / price × 100)`. Active price is `salePrice` only inside the sale window. UI shows tag, slashed original, and active price.

**Product images.** Every product has one `mainImage` and an ordered `gallery` of up to 8 more. Store references (id + Storage path), never raw URLs, and build sized URLs at render time.

```text
products/{productId}
  mainImage:   { id, path, alt, width, height, blur }
  gallery:     [{ id, path, alt, width, height, blur, color? }]   // ordered, max 8
  colorImages: { "Black": [imageId, ...], "Grey": [imageId, ...] } // swaps the gallery by color
```

- **Admin image manager:** shows every image with its reference id, path, dimensions, file size and alt text, and lets you drag to reorder, set the main image, assign a color, and delete. A product cannot be published without a main image and alt text.
- **Upload pipeline:** files go to `products/{productId}/{imageId}/original` in Firebase Storage. A Storage-triggered function validates type (JPEG, PNG, WebP) and size, strips EXIF data, creates responsive sizes (for example 400, 800, 1200 and 1600 px wide) in WebP/AVIF plus a tiny blur placeholder, then writes the metadata. Bad files are rejected and reported in the admin.
- **Storage rules:** public read for product images, admin-only write, content type and size limits enforced.
- **Storefront:** cards show the main image (second image on hover); the product page has a gallery with thumbnails, swipe on mobile, zoom, color-based switching, reserved aspect ratios, lazy loading for all but the first image, and a placeholder fallback.
- **SEO:** Product structured data lists the images, and Open Graph uses the main image.
- **Orders:** each line item snapshots the main image reference, so order history still shows the product after later edits.

**3D showcase.** Products can have a 3D model next to their photos. Photos stay the primary content; 3D is an extra for products where shape and detail help sell (hoodies, track suits, hats).

- **Format and viewer:** GLB files shown with the `model-viewer` web component, which takes a glTF or GLB file as its source and needs no custom 3D code in the app. It supports orbit controls, auto-rotate, hotspots and a poster image.
- **Load on tap:** show the poster first and load the model only when the customer taps View in 3D. With a poster set, the component does not download the model until the customer acts, which protects mobile data and page speed. Never load models on listing pages.
- **AR:** with the `ar` attribute, ARCore-supported Android devices get an AR button that uses WebXR or Scene Viewer, and a USDZ file (`ios-src`) covers iPhone Quick Look. iPhone users then download the model twice (GLB, then USDZ), so keep files small. AR places the product in the room; it is not a try-on.
- **Budget:** aim for a few MB per model (Meshopt or Draco compression, KTX2 or WebP textures) and cap file size and triangle count at upload.
- **Data:** `products/{id}/models[]` holds `id`, `glbPath`, optional `usdzPath`, `poster` (image reference), `sizeBytes`, `triangles`, `cameraOrbit`, `autoRotate`, `hotspots[{label, position, normal}]` and `colorVariants{color: materialVariant}`.
- **Admin:** upload the GLB (and USDZ if you have one), validate it in a Storage-triggered function, capture the poster from the viewer, set the starting camera angle, add hotspots (drawstring, pocket, cuff), map colors to material variants, preview, then publish. The product list shows a 3D coverage badge.
- **Storage and security:** `products/{productId}/models/{modelId}/model.glb` with an immutable file name, long cache headers, the right content type and admin-only writes. Self-host the viewer script and decoders so your content security policy stays strict.
- **Fallbacks:** no WebGL, a load error, data-saver mode or a slow connection keeps the image gallery and hides the 3D button, and logs a `3d_load_error` event.
- **Analytics:** `view_3d`, `ar_launch` and `3d_load_error`. Compare conversion on products with and without 3D before making more models.
- **Content reality:** the model must match the real product (color, fit, fabric). Start with one to three hero products and judge the results before scaling. Hat try-on with face tracking (a TikTok or Snap effect, or WebAR) is a possible later add-on.

**Jogger on a human figure.** The first 3D asset is the ready jogger model fitted on a human figure, used to show the jogger variants.

- **One GLB, many variants.** Put the figure and jogger in one GLB. For color or fabric variants that share the same shape, use the glTF `KHR_materials_variants` extension. It keeps one copy of the geometry and stores only the extra materials, so each added color costs about one material's worth of data instead of a whole model. Plain colors that differ only by base color add almost nothing; printed or textured variants add their textures.
- **Shape variants need another route.** The extension covers material differences, not shape. For different cuts (tapered vs straight, cuffed vs open hem) use either a separate GLB per style or separately named nodes that the page toggles, and treat each style as its own variant group. Short joggers get their own model on the same figure.
- **Naming rule:** name each material variant exactly like the product color (for example `Black`, `Olive`). The admin reads the variant names from the file, matches them to the product's colors automatically, and warns if a color has no variant or a variant has no color.
- **Color selection:** choosing a color swatch changes the active 3D variant and the gallery together. Size does not change the model, so show a fit note such as Model is 180 cm and wears M.
- **Extra fields on each model:** `figure` (`type`, `heightCm`, `poseName`), `sizeWorn`, `variantMap` (product color or SKU → material variant name) and `styleModels[]` for shape variants.
- **The figure:** a neutral standing pose, with the same figure and lighting for every product so the catalog looks consistent. A faceless mannequin or stylized figure avoids uncanny faces and keeps files small. If you use a realistic human avatar, confirm you own it or hold a commercial license. Start static with auto-rotate, since animation (walking, turning) adds file size.
- **Making the file:** build or fit the jogger on the figure in your 3D tool, create one material per color, and export a GLB with the variants. Check whether your exporter version supports material variants; if not, glTF tooling can add them afterwards.
- **Realism checks:** compare each variant's color with the real fabric in daylight on a phone screen, and check that the jogger does not clip through the figure at the waist and cuffs.
- **Free stills:** render front, side and back images of each color from the same model to fill the gallery quickly, label them as 3D renders, and replace them with real photos when you have them.

**Jogger pattern v1 (the one pattern for now).** Reference: the olive green relaxed-fit fleece jogger from the supplied image.

- **Shape:** relaxed, straight leg with an open hem that sits slightly gathered at the ankle; no ribbed cuff. Because there is one shape, one GLB with color variants is enough for v1, and `styleModels[]` stays empty.
- **Details to model:** elastic waistband with a flat drawcord (two cord ends hanging at the front), slanted side pockets, a center front and side seam, and soft folds at the knee and hem.
- **Material:** brushed fleece, matte, with high roughness and a fine fabric normal map. Avoid shine. Keep each color as a material variant that changes only the base color unless a print is added.
- **Hotspots:** drawcord, side pocket, hem.
- **Data:** tag the product with `fit: relaxed` and `pattern: jogger-v1` so later patterns (tapered, cuffed, shorts) can be added as separate styles.
- **Size chart:** take the measurements (waist, hip, rise, inseam, leg opening) from the real pattern, not from the 3D model.
- **Naming:** this shape is closer to a relaxed sweatpant than a tapered, cuffed jogger. Use the name that matches what customers search for, and describe the fit clearly on the product page.

**Reference images in the repo.** Keep reference images for modelling and color matching in `reference/jogger-v1/`, separate from the images the store serves (those live in Firebase Storage).

```text
reference/
  jogger-v1/
    manifest.json          # one entry per image: file, view, color, source, rights, notes
    front.jpg  back.jpg  side.jpg
    detail-drawcord.jpg  detail-pocket.jpg  detail-hem.jpg  detail-waistband.jpg
    fabric-closeup.jpg
    color-olive-daylight.jpg
    measurements.jpg       # size sheet: waist, hip, rise, inseam, leg opening
```

- **Shots that help most:** front, back and side on a plain background; close-ups of the drawcord, pocket, hem and waistband; a fabric close-up; each color photographed in daylight next to a gray card or color checker; and a measurement sheet.
- **Consistency:** the same lighting and angle across colors, at least 2000 px on the long edge, no heavy filters.
- **Manifest:** record file name, view, color name, source, who owns the rights, and notes for every image, so Kiro and any modeler know what each file is for.
- **Repo hygiene:** commit web-sized copies and keep originals elsewhere; use Git LFS for large files (and GLBs); strip EXIF location data; keep the repo private until launch; upload only images you own or have a license for.
- **Steering file:** add `.kiro/steering/reference.md` telling Kiro where the references are and that they win over assumptions when they disagree with a written spec. Check Kiro's current docs for how steering files point to other files.

Reference: [Khronos on material variants for 3D commerce](https://www.khronos.org/blog/streamlining-3d-commerce-with-material-variant-support-in-gltf-assets).

References: [model-viewer and AR on Android](https://developers.google.com/ar/develop/webxr/model-viewer?hl=en), [lazy-loading model-viewer](https://www.npmjs.com/package/@cloudfour/lite-model-viewer).

**Order states.** `pending → paid → processing → shipped → delivered`, plus `cancelled` and `refunded`. Any other transition is rejected.

**Remita flow.**

1. Client calls a Cloud Function with cart + address.
2. Function recomputes totals, creates a `pending` order with a unique order reference and a payment attempt record, then calls Remita to generate an RRR (merchant ID, service type ID, order ID, amount, payer name, email and phone, description, signed with your API key). It saves the RRR on the attempt and returns the checkout URL.
3. Customer pays on Remita's page using the channels enabled on your account (card, bank transfer, USSD).
4. Customer returns to the return URL. The page only shows status; a Cloud Function checks status with Remita by RRR or order ID and marks the order paid only if the status is successful and the amount matches.
5. A scheduled job runs the same status check for `pending` attempts, so a customer who closes the tab after paying is still confirmed. If Remita enables server notifications on your account, handle them idempotently and still confirm with a status check.

**Signing and units.** Hash formulas and header formats differ between Remita products and versions. A commonly used pattern is a SHA-512 hash of merchant ID, service type ID, order ID, amount and API key to sign RRR generation, but confirm every formula, the amount unit (naira or kobo), and the demo and live hosts against Remita's current documentation and the demo environment before coding. Keep all signing in one module with unit tests built from Remita's published examples.

**Provider abstraction.** Payments sit behind a `PaymentProvider` interface (`createCheckout`, `queryStatus`, `verifyNotification`, `refund`). Remita is the first adapter. OPay or another gateway can be added later as a second adapter without touching orders, stock or the admin (spec 11).

**Payment attempts.** An order can have many attempts (`orders/{id}/paymentAttempts/{attemptId}`: provider, reference, RRR, amount, status). A retry creates a new attempt with a new reference; the first verified success pays the order.

**Drops.** `startAt`, `endAt`, `totalUnits`, `unitsLeft`, `maxPerCustomer`. Start time is enforced server-side at checkout. Stock decrement is a transaction. Abandoned holds release stock after `CART_HOLD_MINUTES`. If expected traffic is high, add a queue or distributed counters.

**Pre-orders.** Separate pool with `preorderCap`, `shipDate`, clear refund and delay policy shown at checkout.

**Collections.** `products`, `drops`, `orders`, `users` (+ `addresses`), `subscribers`, `coupons`, `deliveryZones`, `auditLog`, `inventoryMovements`.

## 9. Everything needed to reach production

### 9.1 Business and accounts

- Register the business (CAC) if not already done; the brand should sit under a registered name. Open a Remita merchant account, confirm its current onboarding requirements, and get your merchant ID, service type ID and API key for demo and live. Ask Remita for your fee rates and compare them with other gateways before committing.
- Settlement bank account in the business name.
- Domain (e.g. `.com` or `.com.ng`) and DNS access.
- Professional email (support@, orders@) on your domain.
- Accounts: Firebase/Google Cloud (Blaze plan, required for Cloud Functions calling outside services), Vercel or Firebase Hosting, Remita, email provider, Sentry, GitHub.
- Ask an accountant about VAT and tax treatment, and decide whether displayed prices include tax.

### 9.2 Legal and compliance pages

Terms of sale, privacy policy, returns and exchange policy, shipping policy, pre-order policy, cookie notice. Handle personal data per Nigeria's data protection law (NDPA): consent for marketing, a way to delete data, and check whether you must register with the data protection regulator at your scale. Get a lawyer to review the final texts.

### 9.3 Environments and delivery pipeline

- Three Firebase projects: `margzjin-dev`, `margzjin-staging`, `margzjin-prod`.
- CI on every pull request: type-check, lint, unit tests, rules tests on emulators, e2e smoke tests.
- Deploy staging from `main`; production only from a tagged release with manual approval.
- Secrets set per environment; no shared keys.
- Written rollback plan: redeploy previous release; feature flags (Remote Config) to switch off pre-orders or drops instantly.

### 9.4 Hosting, domain and email

- Connect the domain, force HTTPS, set `www` redirects.
- Set SPF, DKIM and DMARC for the sending domain before sending any email.
- Point Remita's return URL (and notification URL, if enabled on your account) at the production endpoints, after demo-environment tests pass.
- CDN for images; WebP/AVIF; set cache headers.

### 9.5 Security checklist

- Rules tests passing; no open read/write paths; Storage rules restrict uploads to admins.
- App Check enforced; rate limits on checkout, coupon, signup, newsletter.
- Admin accounts use 2FA and a minimal role; custom claims verified server-side.
- Secrets in Secret Manager; live Remita credentials exist only in prod.
- Dependency audit; Dependabot or Renovate on.
- Payments confirmed only by a server-side status check; keys and hashes redacted from logs.

### 9.6 Data safety and observability

- Scheduled Firestore exports to a Cloud Storage bucket; test a restore once.
- Sentry for web and functions; alerts for function error spikes, failed webhooks, amount mismatches, and orders stuck `pending`.
- Uptime monitor on the homepage and a health endpoint.
- Budget alerts in Google Cloud and per-API quotas.
- Firestore → BigQuery export enabled; Looker Studio dashboard for revenue, funnel, drop sell-through, pre-order conversion, repeat purchase rate.

### 9.7 Quality gates before launch

| Gate | Target |
| --- | --- |
| Payment test matrix | Success, failed card, abandoned payment, closed tab before redirect, duplicate webhook, wrong amount, refund |
| Concurrency | Two users buying the last unit; drop with many simultaneous buyers |
| Real-device test | Mid-range Android on slow 3G/4G, plus iPhone Safari |
| Performance | Good Core Web Vitals on product and listing pages |
| SEO | Sitemap, robots, canonical URLs, Product structured data |
| Accessibility | Keyboard navigation, contrast, alt text |
| Emails | Order confirmation, shipped, delivered render and land in inbox, not spam |
| Admin | Full cycle: create product → sell → ship → refund |

### 9.8 Operations before day one

- Real product content: photography, size guide, fabric and care details, accurate stock counts.
- Delivery fees per state confirmed with your courier; packaging and dispatch routine defined.
- Customer support channel (WhatsApp Business, email) and a reply-time promise.
- Returns and exchange process written down.
- A soft launch to a small group first, with live Paystack and a small real order.

### 9.9 Go-live runbook

1. Freeze code; tag release.
2. Deploy functions and rules to prod; deploy web.
3. Switch to live Remita credentials and the live hosts in prod secrets; confirm the return and notification URLs.
4. Bootstrap the first admin; load products.
5. Place a real low-value order end to end; verify paid status, stock, email, admin view; refund it.
6. Turn on App Check enforcement and alerts.
7. Announce to the newsletter list and socials; first limited drop only after a week of stable regular sales.
8. Watch dashboards and logs closely for the first 72 hours.

### 9.10 After launch

Weekly review of funnel drop-off, failed payments and support questions; monthly cost review; quarterly dependency and rules review; add abandoned-cart recovery, back-in-stock alerts, reviews, and logistics aggregator integration as the next releases.

## 10. Realistic timeline (solo developer with Kiro)

Specs 01–04 ≈ 2–3 weeks, specs 05–07 ≈ 2–3 weeks, specs 08–10 ≈ 2–3 weeks, plus 1–2 weeks of hardening, content and soft launch; spec 11 (second gateway) is post-launch. Treat this as a planning estimate; payments testing and business verification usually take longer than expected, so start Remita merchant onboarding in week one.

## 11. Definition of done for v1

A customer can browse, sign up or check out as guest, pay with Remita, receive an email, and track the order. An admin can publish products, run a drop and a pre-order, manage orders and refund. No payment is ever marked paid without a verified status check, no stock is oversold, no secret is exposed in the client, and every critical path has a test.

## 12. Remita integration notes (spec 06)

Remita pays through a Remita Retrieval Reference (RRR) generated for each order, and everything in this spec follows from that.

- **The RRR** uniquely identifies and carries the payment details of one transaction. You generate it from your server, send the customer to Remita's checkout with it, then check its status.
- **Calls you need at launch:** generate RRR (invoice), check status by RRR, check status by order ID. Split payments and direct-debit mandates exist but are not needed yet.
- **Hosts:** third-party integrations show the checkout on `remitademo.net` for demo and `login.remita.net` for live. Confirm the API hosts for each environment with Remita.
- **Payment attempt states:** `created` (RRR generated) → `pending` (customer sent to Remita) → `successful` | `failed` | `expired`. An order turns `paid` only from a verified `successful` attempt.
- **Test matrix:** success; failed payment; abandoned payment; tab closed after paying; return page opened twice; amount tampered; RRR from another order; Remita status endpoint down (the order stays `pending` and the job retries).

**Confirm with Remita before coding spec 06:**

| Question | Why it matters |
| --- | --- |
| Exact hash and header formulas for generating an RRR and checking status | A wrong formula fails every request |
| Amount unit (naira or kobo) in requests and responses | You store kobo; the adapter must convert at the edge |
| Are server notifications (webhooks) available on your account? | Decides whether polling is the only safety net |
| Refund process: API or manual | Decides how the admin refund button works |
| Channels enabled on your account (card, transfer, USSD) | Sets what customers see at checkout |
| Fees and settlement timing | Affects pricing and cash flow |
| Demo credentials and test cards | Needed for the test matrix |
| Rate limits on status checks | Sets the reconciliation job's pace |

## 13. Ready-to-paste Kiro prompts, one per spec

Start each in Kiro's spec mode. Review its `requirements.md` and `design.md` before it writes code.

**01-foundation**

```text
Create the MARGZJIN monorepo: apps/web (Next.js App Router, TypeScript strict, Tailwind),
functions (Firebase Cloud Functions 2nd gen, TypeScript), packages/shared (Zod schemas,
money utils in kobo, order state machine skeleton), firebase/ (rules, indexes). Add ESLint,
Prettier, Vitest, Firebase emulators (auth, firestore, database, functions, storage), GitHub
Actions CI (typecheck, lint, test, rules tests), .env.example from the steering docs, and a
README with local setup. Do not add features yet.
```

**02-auth-and-roles**

```text
Add Firebase Auth (email/password + Google), a users document created on first sign-in,
a profile page, route guards, and an admin custom-claim script that grants admin:true to
ADMIN_BOOTSTRAP_EMAIL once. Enforce roles in Firestore rules and in functions. Include
emulator tests proving a non-admin cannot read or write admin data.
```

**03-catalog-and-admin-products**

```text
Build the catalog model and admin product management: products, variants (size, color, SKU,
stock, price, salePrice, saleStartsAt, saleEndsAt), categories (Joggers, Track Suits, Short
Joggers, Hoodies, Hats), and a status model (draft, published, preorder, limited_drop,
sold_out, archived). A shared pricing util computes the active price and discount percent.
Images: each product has one mainImage and an ordered gallery (max 8) of image references
(id, Storage path, alt text, width, height, blur placeholder, optional color). Upload to
Firebase Storage under products/{productId}/{imageId}/original; a Storage-triggered function
validates type and size, strips EXIF, creates responsive WebP/AVIF sizes and a blur
placeholder, and writes the metadata. Admin UI: list, create, edit, publish/unpublish, bulk
stock edit, and an image manager showing every image's reference id, path, dimensions and
alt text, with drag-to-reorder, set-main, assign-color and delete. Block publishing without
a main image and alt text. Unit-test the pricing util and the image metadata validation.
```

**04-storefront**

```text
Build the storefront: home, category/listing pages with filters (category, size, color,
price), sort and search; product cards showing the main image (second image on hover);
product detail page with a gallery (main image + thumbnails, swipe on mobile, zoom,
color-based image switching), size/color selector, per-variant stock, price tag, discount
tag and slashed price. Reserve image aspect ratios, lazy-load all but the first image, use
blur placeholders and a fallback image. Use ISR/SSR, metadata with the main image for Open
Graph, a sitemap, and Product structured data listing all images. Mobile-first; target
good Core Web Vitals on a throttled mobile profile.
```

**05-cart-checkout-addresses**

```text
Build cart and checkout up to payment: persistent cart (local for guests, Firestore for
users), coupons, a State->LGA address form with landmark and Nigerian phone validation,
saved addresses, delivery fee from deliveryZones, and a createOrder function that recomputes
totals server-side, snapshots line items and creates a pending order. Reject any
client-supplied totals. Add emulator and unit tests for tampering and coupon limits.
```

**06-remita-payments**

```text
Implement the PaymentProvider interface (createCheckout, queryStatus, verifyNotification,
refund) and the Remita adapter: generate an RRR for a pending order, store a payment
attempt, return the checkout URL, build the return page (display only), and a confirmPayment
function that checks status by RRR or order ID, verifies reference and amount, marks the
order paid once (idempotent) and decrements stock. Add a scheduled reconcilePending function,
an admin refund workflow, and per-order payment attempt records. Keep all signing in one
module with unit tests. Use the demo environment. Do not assume hash formulas or amount
units beyond what Remita's docs state; leave clearly marked TODOs for anything unconfirmed.
```

**07-orders-and-fulfilment**

```text
Add the order state machine (pending, paid, processing, shipped, delivered, cancelled,
refunded) with allowed transitions in packages/shared; admin order management (filters,
status changes, tracking info, packing slip print view); an audit log for every admin
action; transactional emails (confirmation, shipped, delivered) via Resend; and customer
order history with tracking.
```

**08-preorders**

```text
Add pre-orders: products with preorder status, preorderCap, shipDate and a separate stock
pool; a pre-order page; clear policy text at checkout; and server-side cap enforcement under
concurrent purchases using transactions. Admin can set the cap and ship date and see
pre-order counts.
```

**09-limited-drops**

```text
Add limited drops: a drops collection (productId, startAt, endAt, totalUnits, unitsLeft,
maxPerCustomer); a drops page with a server-time countdown; live units left via Realtime
Database; a checkout hold using CART_HOLD_MINUTES that releases stock; per-user limits; bot
protection with App Check; and a notify-me signup. Enforce start time and stock in
functions with transactions. Add a load-test script showing the last unit cannot be oversold.
```

**10-newsletter-analytics-hardening**

```text
Add newsletter signup (footer, checkout checkbox, drop page) with explicit consent and
unsubscribe, synced to Brevo. Add GA4 and pixel events (view_item, add_to_cart,
begin_checkout, purchase, drop_page_view, newsletter_signup), Firestore-to-BigQuery export
notes, App Check enforcement, rate limiting on checkout/coupon/signup/newsletter, Sentry for
web and functions, and scheduled Firestore backups.
```

**11-second-gateway (post-launch, optional)**

```text
Add OPay as a second adapter behind PaymentProvider with its own callback endpoint and
reconciliation job, a payment-method choice in checkout controlled by Remote Config,
per-attempt records, and an automatic duplicate-payment flag when two attempts on one order
succeed. Test both gateways and the duplicate case.
```

**12-3d-showcase (after the storefront works; can follow launch)**

```text
Add a 3D showcase to products, first for the jogger model fitted on a human figure. Data:
products/{id}/models[] with glbPath, optional usdzPath, poster image ref, sizeBytes,
triangles, cameraOrbit, autoRotate, hotspots, figure {type, heightCm, poseName}, sizeWorn,
variantMap (product color or SKU -> KHR_materials_variants name) and styleModels[] for shape
variants. Admin: upload a GLB (and optional USDZ) to Firebase Storage under
products/{productId}/models/{modelId}/; a Storage-triggered function validates file type,
size limit and glTF validity, reads the material variant names, and rejects bad files; the
admin auto-matches variant names to the product's colors and warns on mismatches; capture a
poster and front/side/back stills from the viewer; set the starting camera angle; add
hotspots; preview each variant before publishing; show a 3D coverage badge in the product
list. Storefront: on the product page show the poster with a View in 3D button and load the
model only on tap using the model-viewer web component (self-host the script and any
decoders). Selecting a color swatch switches both the gallery and the active 3D variant;
show the fit note (model height and size worn). Include auto-rotate, orbit controls,
hotspots and AR on supported devices. Never load models on listing pages. Fall back to the
image gallery on no WebGL, load errors or data-saver mode. Log view_3d, ar_launch,
3d_load_error and variant_view events. Add tests for upload validation, variant matching,
fallback behavior, and a performance check on a throttled mobile profile.
```

## 14. Kiro hooks to set up

| Trigger | Action |
| --- | --- |
| Save in `functions/` or `packages/shared/` | Run typecheck and unit tests |
| Change to `firebase/*.rules` | Run the emulator rules tests |
| Change to pricing or money utilities | Run the pricing tests |
| Before every commit | Block `.env` files and anything that looks like a secret key |
| A task group marked done | Run lint and the full test suite |

## 15. Adding a second gateway later (spec 11)

- Keep one order with many payment attempts, each with its own unique reference and provider.
- Give each gateway its own endpoints, verifier and reconciliation job.
- The first verified success pays the order; a later success on the same order is flagged for refund automatically.
- Refund through the gateway that took the money, and store the provider on every attempt.
- Switch each gateway on or off with Remote Config, so an outage can be handled without a deploy.

## 16. Sources

These are third-party references. Remita's own documentation is the authority and should be checked before coding spec 06.

- [Remita Billing Gateway SDK for Node](https://npmjs.com/package/remita-billing-gateway): defines the RRR.
- [Remita JS wrapper](https://www.npmjs.com/package/%40ayorcodes%2Fremita-js): lists invoice generation, status by RRR or order ID, and mandates.
- [PayBridge Remita adapter](https://github.com/teesofttech/PayBridge/pull/29/files): shows the RRR request pattern and demo and live checkout hosts.

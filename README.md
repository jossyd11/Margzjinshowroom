# MARGZJIN

Storefront for a Nigerian clothing brand (joggers, track suits, hoodies, hats). Next.js + Firebase + Remita.
The full product plan is in [`MARGZJIN — Kiro Build Blueprint…md`](./MARGZJIN%20—%20Kiro%20Build%20Blueprint,%20.env%20Reference%20&%20Production%20Guide.md).

## Run it locally (no accounts needed)

```bash
npm install
cp .env.example apps/web/.env.local     # optional; defaults work
npm run dev                              # http://localhost:3000
```

Defaults: a local JSON store (`apps/web/.data/`, seeded with 2 products and coupon `WELCOME10`) and a **mock payment
gateway** that imitates Remita's RRR flow (hosted pay page, status query). Admin is at `/admin`; dev password `margzjin-admin`.

Try it: pick a color and size on a product, add to cart, check out, press "Pay successfully" on the mock page, and watch the order become `paid` in `/admin/orders`.

## Layout

| Path | What |
| --- | --- |
| `apps/web` | Storefront, cart, checkout, return page, order tracking, `/admin`, API routes |
| `packages/shared` | Zod schemas, money (kobo), pricing/discount, order state machine, Nigeria states/LGAs |
| `packages/core` | Server-only logic: createOrder, payments (confirm/reconcile), admin ops, `Store` (file + Firestore), payment providers (mock + Remita) |
| `functions` | Cloud Functions 2nd gen wrappers (`createOrderAndPay`, `confirmPaymentCall`, `reconcilePendingJob`) |
| `firebase` | Firestore, Realtime DB and Storage rules, indexes |
| `tests/rules` | Rules tests (emulator) |
| `reference/` | Product reference photos and manifest |

## Commands

```bash
npm test                # unit tests (shared + core on the local file store)
npm run typecheck       # all workspaces
npm run build           # Next.js production build
npm run test:emulator   # core suite on the Firestore emulator + security rules tests (needs Java 21+)
npm run build -w functions
npm run images          # regenerate web-size product images + blur placeholders from reference/originals
```

## How payment safety works

1. `createOrder` ignores anything but ids, quantities, address and coupon code (strict schema; a `total` field is rejected) and recomputes every price, discount, delivery fee and total from the database.
2. `startPayment` stores an attempt with a unique reference, asks the gateway for an RRR, and returns the hosted checkout URL.
3. The return page only calls `POST /api/payments/confirm`, which makes the **server** query the gateway. The order becomes `paid` only if the status is successful and the gateway's reference and amount equal what we stored. Stock is decremented, and the coupon redeemed, in one transaction, once.
4. Repeat confirmations return `already_paid`. A second successful attempt on a paid order is flagged `duplicate_payment`. Mismatches leave the order `pending` and flagged `needs_review`.
5. `POST /api/cron/reconcile` (Bearer `CRON_SHARED_SECRET`) or the scheduled function re-checks pending orders and cancels abandoned ones after 24 h.

## Going live with Remita

`packages/core/src/remita-signing.ts` and `remita-provider.ts` follow the common SHA-512 pattern from the blueprint but every formula, endpoint path, the amount unit and the success codes are marked `TODO(confirm-with-remita)`. Verify them against Remita's docs and demo environment, then set `PAYMENT_PROVIDER=remita` and the `REMITA_*` variables. The tests use self-computed vectors, not Remita's published examples; add those.

## Known gaps (see the summary in the PR/chat)

Customer accounts (Firebase Auth), limited drops, 3D showcase, OPay, GA4/pixels, Brevo sync, Sentry, App Check, Storage-based image pipeline, full 774-LGA data, and a real size chart are not built yet.

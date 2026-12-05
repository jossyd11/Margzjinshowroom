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

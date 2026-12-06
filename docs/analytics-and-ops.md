# Analytics, backups and monitoring

## Events (GA4 names, mapped to Meta and TikTok standard events)
`view_item`, `add_to_cart`, `begin_checkout`, `purchase` (fired once per order on the return page after the server confirms payment),
`drop_page_view`, `newsletter_signup`, and the 3D events `view_3d`, `variant_view`, `ar_launch`, `3d_load_error`.
Events load only after the visitor accepts the cookie notice. Set `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_META_PIXEL_ID`, `NEXT_PUBLIC_TIKTOK_PIXEL_ID`.
Events are also kept in `window.__mzEvents` for QA. In GA4, mark `purchase` as a key event and build the funnel `view_item → add_to_cart → begin_checkout → purchase` in Explore.

## Firestore → BigQuery
1. Firebase console → Extensions → install **Stream Firestore to BigQuery** for `orders` (and `products`, `drops` if wanted). Dataset `margzjin_analytics`, table prefix `orders`.
2. Backfill existing documents once with the extension's import script.
3. Looker Studio: connect the `orders_raw_latest` view. Useful tiles: revenue by day (`paidAt`, status in paid/processing/shipped/delivered), funnel from GA4, drop sell-through (`drops.totalUnits - unitsLeft`), pre-order conversion (`isPreorder`), repeat purchase rate (orders per `customer.email`).
4. Orders hold personal data. Restrict the dataset to the team and exclude `customer`/`address` fields in the extension config if the dashboards do not need them (NDPA data minimisation).

## Backups
`backupFirestoreJob` (functions) exports Firestore to `BACKUP_BUCKET` daily at 02:00 Lagos time. Grant its service account `roles/datastore.importExportAdmin` and write access to the bucket,
set a bucket lifecycle rule (e.g. delete after 90 days). **Test a restore once**: `gcloud firestore import gs://<bucket>/<date>/ --project <staging>`.

## Monitoring
- Errors: set `SENTRY_DSN`. The server and functions send redacted reports (keys, hashes and tokens removed). Browser errors and source maps need the full `@sentry/nextjs` SDK later.
- Alert on: function error spikes, orders stuck `pending`, any order with `amount_mismatch`, `duplicate_payment` or `stock_shortage` flags (shown on the admin dashboard), budget thresholds in Google Cloud.
- Uptime: point a monitor at `GET /api/health` (returns 503 if the data store is unreachable).
- Scheduler: call `POST /api/cron/reconcile` with `Authorization: Bearer $CRON_SHARED_SECRET` every 10 minutes if you host the web app without Cloud Functions.

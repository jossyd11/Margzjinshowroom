# Security
- Customers read published products and only their own orders/profile/addresses.
- Only Cloud Functions write payment status, stock, and order totals.
- Admin = Firebase custom claim admin:true, enforced in rules AND functions.
- Rules changes require emulator tests. Enable App Check. Rate-limit signup,
  coupon, newsletter and checkout endpoints.
- Never mark an order paid from the return page or the browser. Only a
  server-side Remita status check that matches the order reference and amount
  can do that. Redact keys and hashes from logs.

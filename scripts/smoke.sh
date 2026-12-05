#!/usr/bin/env bash
# End-to-end smoke test against a running server with PAYMENT_PROVIDER=mock. Usage: DATA=<DATA_DIR> scripts/smoke.sh [base-url]
B=${1:-http://localhost:3100}; H='Content-Type: application/json'; DATA=${DATA:-.data}
ITEMS='[{"productId":"relaxed-fleece-jogger","sku":"OLIV-M","qty":2}]'
ADDR='{"fullName":"Ada Obi","phone":"08031234567","line1":"12 Allen Ave","landmark":"Near the mall","lga":"Ikeja","state":"Lagos"}'
j() { python3 -c "import sys,json; d=json.load(sys.stdin); print($1)"; }
echo "--- quote (sale price + WELCOME10 + Lagos fee)"; curl -s -X POST $B/api/quote -H "$H" -d "{\"items\":$ITEMS,\"state\":\"Lagos\",\"couponCode\":\"welcome10\"}" | j "{k:d[k] for k in ['subtotal','discount','deliveryFee','total']}"
echo "--- tampered checkout (client total) must be rejected"; curl -s -w " [%{http_code}]\n" -X POST $B/api/checkout -H "$H" -d "{\"items\":$ITEMS,\"email\":\"ada@example.com\",\"acceptTerms\":true,\"total\":100,\"address\":$ADDR}"
echo "--- real checkout"; R=$(curl -s -X POST $B/api/checkout -H "$H" -d "{\"items\":$ITEMS,\"email\":\"ada@example.com\",\"acceptTerms\":true,\"newsletterOptIn\":true,\"couponCode\":\"WELCOME10\",\"address\":$ADDR}"); echo $R
OID=$(echo $R | j "d['orderId']"); RRR=$(echo $R | grep -o 'mock-pay/[0-9]*' | cut -d/ -f2)
echo "--- confirm BEFORE paying (must stay pending)"; curl -s -X POST $B/api/payments/confirm -H "$H" -d "{\"orderId\":\"$OID\",\"rrr\":\"$RRR\"}"; echo
echo "--- customer pays on gateway"; curl -s -X POST $B/api/mock-gateway -H "$H" -d "{\"rrr\":\"$RRR\",\"outcome\":\"successful\"}"; echo
echo "--- confirm x3 (once paid, then idempotent)"; for i in 1 2 3; do curl -s -X POST $B/api/payments/confirm -H "$H" -d "{\"orderId\":\"$OID\"}"; echo; done
python3 - <<PY
import json
d=json.load(open('$DATA/store.json'))
p=[x for x in d['products'] if x['id']=='relaxed-fleece-jogger'][0]
print('OLIV-M stock (expect 10):', [v['stock'] for v in p['variants'] if v['sku']=='OLIV-M'], '| coupon used (expect 1):', d['coupons'][0]['used'], '| subscribers:', [s['email'] for s in d['subscribers']])
PY
echo "--- track page right email / wrong email"; curl -s "$B/orders/track?ref=$OID&email=ada@example.com" | grep -o -E '>paid<|PAID' | head -1; curl -s "$B/orders/track?ref=$OID&email=wrong@example.com" | grep -c "find an order"
echo $OID > .smoke-oid

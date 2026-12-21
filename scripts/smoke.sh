#!/usr/bin/env bash
# End-to-end smoke test against a running server (PAYMENT_PROVIDER=mock, STORE=file, AUTH_MODE=local).
# Usage: DATA=<DATA_DIR> SESSION_SECRET=<same as server> scripts/smoke.sh [base-url]
B=${1:-http://localhost:3100}; H='Content-Type: application/json'; DATA=${DATA:-.data}
j() { python3 -c "import sys,json; d=json.load(sys.stdin); print($1)"; }
ok() { echo "  $1"; }
ITEMS='[{"productId":"relaxed-fleece-jogger","sku":"OLIV-M","qty":2}]'
ADDR='{"fullName":"Ada Obi","phone":"08031234567","line1":"12 Allen Ave","landmark":"Near the mall","lga":"Ikeja","state":"Lagos"}'
curl -s -o /dev/null $B/                      # first request seeds the store
echo "== purchase flow"
curl -s -X POST $B/api/quote -H "$H" -d "{\"items\":$ITEMS,\"state\":\"Lagos\",\"couponCode\":\"welcome10\"}" | j "{k:d[k] for k in ['subtotal','discount','deliveryFee','total']}"
curl -s -w " [%{http_code}] tampered total\n" -X POST $B/api/checkout -H "$H" -d "{\"items\":$ITEMS,\"email\":\"ada@example.com\",\"acceptTerms\":true,\"total\":100,\"address\":$ADDR}"
curl -s -w " [%{http_code}] LGA from wrong state\n" -X POST $B/api/checkout -H "$H" -d "{\"items\":$ITEMS,\"email\":\"ada@example.com\",\"acceptTerms\":true,\"address\":{\"fullName\":\"A B\",\"phone\":\"08031234567\",\"line1\":\"x street\",\"lga\":\"Kano Municipal\",\"state\":\"Lagos\"}}"
# logged-in customer: forge a session for a user we insert into the store
UID1=11111111-1111-1111-1111-111111111111
python3 - <<PY
import json
p='$DATA/store.json'; d=json.load(open(p))
d['users']=[u for u in d['users'] if u['uid'] not in ('$UID1','22222222-2222-2222-2222-222222222222')]
d['users'].append({'uid':'$UID1','email':'ada@example.com','name':'Ada','createdAt':'2026-12-05T00:00:00Z'})
d['users'].append({'uid':'22222222-2222-2222-2222-222222222222','email':'admin@margzjin.test','name':'Boss','createdAt':'2026-12-05T00:00:00Z','admin':True})
json.dump(d,open(p,'w'))
PY
cookie() { node -e 'const c=require("crypto");const v=process.argv[1]+"."+(Date.now()+3600000);console.log("mz_session="+v+"."+c.createHmac("sha256",process.env.SESSION_SECRET||"dev-only-secret-change-me").update(v).digest("hex"))' "$1"; }
CU="$(cookie $UID1)"; CA="$(cookie 22222222-2222-2222-2222-222222222222)"
R=$(curl -s -X POST $B/api/checkout -H "$H" -H "Cookie: $CU" -d "{\"items\":$ITEMS,\"email\":\"ada@example.com\",\"acceptTerms\":true,\"newsletterOptIn\":true,\"couponCode\":\"WELCOME10\",\"address\":$ADDR}"); echo "  $R"
OID=$(echo $R | j "d['orderId']"); RRR=$(echo $R | grep -o 'mock-pay/[0-9]*' | cut -d/ -f2)
curl -s -X POST $B/api/payments/confirm -H "$H" -d "{\"orderId\":\"$OID\",\"rrr\":\"$RRR\"}" | j "'before paying -> '+d['status']+'/'+d['result']"
curl -s -X POST $B/api/mock-gateway -H "$H" -d "{\"rrr\":\"$RRR\",\"outcome\":\"successful\"}" >/dev/null
for i in 1 2 3; do curl -s -X POST $B/api/payments/confirm -H "$H" -d "{\"orderId\":\"$OID\"}" | j "'confirm $i -> '+d['status']+'/'+d['result']+' total='+str(d.get('total'))"; done
python3 - <<PY
import json
d=json.load(open('$DATA/store.json')); p=[x for x in d['products'] if x['id']=='relaxed-fleece-jogger'][0]
print('  stock OLIV-M (expect 10):',[v['stock'] for v in p['variants'] if v['sku']=='OLIV-M'],'| coupon used (expect 1):',d['coupons'][0]['used'],'| order uid linked:',[o.get('uid')==('$UID1') for o in d['orders'] if o['id']=='$OID'])
PY
echo "== accounts"
curl -s -H "Cookie: $CU" $B/api/account/me | j "'me: '+d['user']['email']"
curl -s -o /dev/null -w "  /account no cookie -> %{http_code} %{redirect_url}\n" $B/account
curl -s -H "Cookie: $CU" $B/account | sed 's/<!-- -->//g' | grep -o "$OID" | head -1 | sed 's/^/  order in history: /'
curl -s -o /dev/null -w "  customer on /admin -> %{http_code} %{redirect_url}\n" -H "Cookie: $CU" $B/admin
curl -s -o /dev/null -w "  forged cookie on /admin -> %{http_code} %{redirect_url}\n" -H "Cookie: mz_session=${UID1}.9999999999999.deadbeef" $B/admin
echo "== admin pages (admin cookie)"
for p in admin admin/orders admin/orders/$OID admin/orders/$OID/packing admin/products admin/products/relaxed-fleece-jogger admin/products/relaxed-fleece-jogger/models admin/products/new admin/coupons admin/drops admin/settings admin/delivery admin/customers admin/audit; do curl -s -o /dev/null -w "  $p %{http_code}\n" -H "Cookie: $CA" "$B/$p"; done
echo "== 3D assets"
curl -s -o /dev/null -w "  viewer script %{http_code} %{size_download}B\n" $B/vendor/model-viewer.min.js
curl -s -o /dev/null -w "  placeholder glb %{http_code} %{content_type}\n" $B/models/placeholder-jogger.glb
curl -s -o /dev/null -w "  model route traversal -> %{http_code}\n" "$B/m/..%2f..%2fstore.json"
echo "== limited drop"
python3 - <<PY
import json,datetime as dt
p='$DATA/store.json'; d=json.load(open(p)); now=dt.datetime.utcnow()
iso=lambda t:t.strftime('%Y-%m-%dT%H:%M:%S.000Z')
for x in d['products']:
    if x['id']=='tie-dye-fleece-jogger': x['status']='limited_drop'
d['drops']=[{'id':'pink-drop','productId':'tie-dye-fleece-jogger','startAt':iso(now+dt.timedelta(hours=1)),'endAt':iso(now+dt.timedelta(hours=5)),'totalUnits':2,'unitsLeft':2,'maxPerCustomer':1,'perCustomer':{}},
          {'id':'future','productId':'nope','startAt':iso(now+dt.timedelta(days=1)),'endAt':iso(now+dt.timedelta(days=2)),'totalUnits':1,'unitsLeft':1,'maxPerCustomer':1,'perCustomer':{}}]
json.dump(d,open(p,'w'))
PY
DI='[{"productId":"tie-dye-fleece-jogger","sku":"PINK-M","qty":1}]'
curl -s $B/api/drops/pink-drop | j "'  snapshot phase='+d['phase']+' units='+str(d['unitsLeft'])+' (server now '+d['now'][:19]+')'"
curl -s -w " [%{http_code}] before start\n" -X POST $B/api/checkout -H "$H" -d "{\"items\":$DI,\"email\":\"a@b.co\",\"acceptTerms\":true,\"address\":$ADDR}" | cut -c1-110
curl -s -X POST $B/api/drops/pink-drop/notify -H "$H" -d '{"email":"fan@x.com","consent":true}'; echo
curl -s -w " [%{http_code}] notify without consent\n" -X POST $B/api/drops/pink-drop/notify -H "$H" -d '{"email":"fan@x.com"}'
python3 - <<PY
import json,datetime as dt
p='$DATA/store.json'; d=json.load(open(p)); now=dt.datetime.utcnow()
for x in d['drops']:
    if x['id']=='pink-drop': x['startAt']=(now-dt.timedelta(minutes=5)).strftime('%Y-%m-%dT%H:%M:%S.000Z')
json.dump(d,open(p,'w'))
PY
for e in a@b.co a@b.co c@d.co e@f.co; do curl -s -w " [%{http_code}] buy as $e\n" -X POST $B/api/checkout -H "$H" -d "{\"items\":$DI,\"email\":\"$e\",\"acceptTerms\":true,\"address\":$ADDR}" | sed 's/{"error":"\([^"]*\)".*}/\1/; s/{"orderId.*}/order created/'; done
curl -s $B/api/drops/pink-drop | j "'  after: phase='+d['phase']+' unitsLeft='+str(d['unitsLeft'])"
echo "== misc"
curl -s -o /dev/null -w "  health %{http_code}\n" $B/api/health
curl -s -o /dev/null -w "  unsubscribe bad token %{http_code}\n" "$B/newsletter/unsubscribe?e=x@y.com&t=bad"
curl -s -w "  cron (needs secret) [%{http_code}]\n" -X POST $B/api/cron/reconcile | cut -c1-60
curl -s -o /dev/null -w "  /drops %{http_code}   /shop %{http_code}\n" $B/drops
echo $OID > .smoke-oid

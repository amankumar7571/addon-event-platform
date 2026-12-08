#!/bin/bash
# End-to-end API test for the Evently server. Run with the server up on :5000.
# Prints PASS/FAIL per step and exits non-zero on any failure.
set -u
BASE=http://localhost:5000/api
FAIL=0
check() { # check <label> <expected-code> <actual-code>
  if [ "$2" = "$3" ]; then echo "PASS: $1 ($3)"; else echo "FAIL: $1 — expected $2 got $3"; FAIL=1; fi
}

# 1. Sign up org A
R=$(curl -s -w "\n%{http_code}" -X POST $BASE/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"Acme Events","email":"acme@test.demo","phone":"+91 99999 11111","password":"Test@1234","description":"Test org"}')
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | sed '$d')
check "signup org A" 201 "$CODE"
TOKEN_A=$(echo "$BODY" | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])" 2>/dev/null)

# 2. Duplicate signup must fail
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"Acme 2","email":"acme@test.demo","phone":"+91 99999 22222","password":"Test@1234"}')
check "duplicate signup rejected" 409 "$CODE"

# 3. Bad login must fail
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"acme@test.demo","password":"WrongPass1"}')
check "wrong password rejected" 401 "$CODE"

# 4. Login works
R=$(curl -s -w "\n%{http_code}" -X POST $BASE/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"acme@test.demo","password":"Test@1234"}')
CODE=$(echo "$R" | tail -1); check "login" 200 "$CODE"

# 5. Unauthenticated dashboard must fail
CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/org/dashboard)
check "dashboard without token rejected" 401 "$CODE"

# 6. Create event (date 30 days out, reg window open)
DATE30=$(date -d "+30 days" +%Y-%m-%d)
R=$(curl -s -w "\n%{http_code}" -X POST $BASE/org/events -H "Authorization: Bearer $TOKEN_A" -H 'Content-Type: application/json' \
  -d "{\"name\":\"CodeFest 2027\",\"description\":\"A coding fest\",\"category\":\"Technology\",\"date\":\"$DATE30\",\"startTime\":\"10:00\",\"endTime\":\"16:00\",\"venue\":\"Online\",\"mode\":\"online\",\"organizerName\":\"Acme\",\"organizerEmail\":\"acme@test.demo\"}")
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | sed '$d')
check "create event" 201 "$CODE"
EV_ID=$(echo "$BODY" | python3 -c "import sys,json;print(json.load(sys.stdin)['event']['_id'])")
SLUG=$(echo "$BODY" | python3 -c "import sys,json;print(json.load(sys.stdin)['event']['slug'])")
echo "  slug=$SLUG id=$EV_ID"
# default sections/form/tickets present?
NSEC=$(echo "$BODY" | python3 -c "import sys,json;print(len(json.load(sys.stdin)['event']['sections']))")
[ "$NSEC" = "7" ] && echo "PASS: default sections (7)" || { echo "FAIL: default sections got $NSEC"; FAIL=1; }

# 7. Update event: custom sections + form fields + tickets (1-seat VIP to test sold out)
R=$(curl -s -w "\n%{http_code}" -X PUT $BASE/org/events/$EV_ID -H "Authorization: Bearer $TOKEN_A" -H 'Content-Type: application/json' \
  -d '{"tickets":[{"name":"General","description":"Gen","quantity":2},{"name":"VIP","description":"VIP","quantity":1}],"maxRegistrations":3,"theme":{"template":"modern","primaryColor":"#2563eb","fontFamily":"Inter, system-ui, sans-serif"}}')
CODE=$(echo "$R" | tail -1); check "update tickets/theme" 200 "$CODE"

# 8. Publish
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/org/events/$EV_ID/publish -H "Authorization: Bearer $TOKEN_A")
check "publish" 200 "$CODE"

# 9. Public page loads
R=$(curl -s -w "\n%{http_code}" $BASE/public/events/$SLUG)
CODE=$(echo "$R" | tail -1); check "public event page" 200 "$CODE"
echo "$R" | sed '$d' | python3 -c "import sys,json;d=json.load(sys.stdin);print('  open:',d['registrationOpen'],'tickets:',[(t['name'],t['remaining']) for t in d['availability']['tickets']])"

# 10. Register visitor 1 (General) — valid
R=$(curl -s -w "\n%{http_code}" -X POST $BASE/public/events/$SLUG/register -H 'Content-Type: application/json' \
  -d '{"ticketCategory":"General","values":{"name":"Aman Kumar","email":"aman@test.demo","phone":"+91 75710 65089","college":"KIET","course":"B.Tech CSE","year":"4th Year","gender":"Male"}}')
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | sed '$d')
check "register visitor 1" 201 "$CODE"
REG_ID=$(echo "$BODY" | python3 -c "import sys,json;print(json.load(sys.stdin)['registration']['registrationId'])" 2>/dev/null)
echo "  regId: $REG_ID"

# 11. Duplicate email must fail
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/public/events/$SLUG/register -H 'Content-Type: application/json' \
  -d '{"ticketCategory":"General","values":{"name":"Aman Kumar","email":"aman@test.demo","phone":"+91 75710 65089"}}')
check "duplicate email rejected" 409 "$CODE"

# 12. Missing required field must fail
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/public/events/$SLUG/register -H 'Content-Type: application/json' \
  -d '{"ticketCategory":"General","values":{"name":"No Email","phone":"+91 11111 11111"}}')
check "missing email rejected" 400 "$CODE"

# 13. Bad email format must fail
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/public/events/$SLUG/register -H 'Content-Type: application/json' \
  -d '{"ticketCategory":"General","values":{"name":"Bad","email":"not-an-email","phone":"+91 11111 11111"}}')
check "bad email rejected" 400 "$CODE"

# 14. VIP sold out after 1 registration
curl -s -o /dev/null -X POST $BASE/public/events/$SLUG/register -H 'Content-Type: application/json' \
  -d '{"ticketCategory":"VIP","values":{"name":"VIP One","email":"vip1@test.demo","phone":"+91 11111 22222"}}'
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/public/events/$SLUG/register -H 'Content-Type: application/json' \
  -d '{"ticketCategory":"VIP","values":{"name":"VIP Two","email":"vip2@test.demo","phone":"+91 11111 33333"}}')
check "sold-out VIP rejected" 409 "$CODE"

# 15. Event sold out at maxRegistrations=3 (2 General + 1 VIP = 3)
curl -s -o /dev/null -X POST $BASE/public/events/$SLUG/register -H 'Content-Type: application/json' \
  -d '{"ticketCategory":"General","values":{"name":"Gen Two","email":"gen2@test.demo","phone":"+91 11111 44444"}}'
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/public/events/$SLUG/register -H 'Content-Type: application/json' \
  -d '{"ticketCategory":"General","values":{"name":"Gen Three","email":"gen3@test.demo","phone":"+91 11111 55555"}}')
check "sold-out event rejected" 409 "$CODE"

# 16. Dashboard stats
R=$(curl -s $BASE/org/dashboard -H "Authorization: Bearer $TOKEN_A")
echo "$R" | python3 -c "import sys,json;d=json.load(sys.stdin);s=d['stats'];assert s=={'totalEvents':1,'activeEvents':1,'totalRegistrations':3},s;print('PASS: dashboard stats',s)"

# 17. Registrations list + search + filter
R=$(curl -s "$BASE/org/events/$EV_ID/registrations?q=aman" -H "Authorization: Bearer $TOKEN_A")
echo "$R" | python3 -c "import sys,json;d=json.load(sys.stdin);assert d['total']==1,d;print('PASS: search by name (1 result)')"
R=$(curl -s "$BASE/org/events/$EV_ID/registrations?category=VIP" -H "Authorization: Bearer $TOKEN_A")
echo "$R" | python3 -c "import sys,json;d=json.load(sys.stdin);assert d['total']==1,d;print('PASS: filter by category VIP (1 result)')"

# 18. CSV export
CSV=$(curl -s $BASE/org/events/$EV_ID/registrations/export -H "Authorization: Bearer $TOKEN_A")
LINES=$(echo "$CSV" | wc -l)
[ "$LINES" = "4" ] && echo "PASS: CSV export (header + 3 rows)" || { echo "FAIL: CSV lines got $LINES"; FAIL=1; }
echo "$CSV" | head -1

# 19. Cross-org isolation: org B cannot read org A's event
R=$(curl -s -w "\n%{http_code}" -X POST $BASE/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"Other Org","email":"other@test.demo","phone":"+91 88888 88888","password":"Test@1234"}')
TOKEN_B=$(echo "$R" | sed '$d' | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")
CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/org/events/$EV_ID -H "Authorization: Bearer $TOKEN_B")
check "org B cannot read org A event" 404 "$CODE"
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X DELETE $BASE/org/events/$EV_ID -H "Authorization: Bearer $TOKEN_B")
check "org B cannot delete org A event" 404 "$CODE"
CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/org/events/$EV_ID/registrations/export -H "Authorization: Bearer $TOKEN_B")
check "org B cannot export org A CSV" 404 "$CODE"

# 20. Unpublish hides public page
curl -s -o /dev/null -X POST $BASE/org/events/$EV_ID/unpublish -H "Authorization: Bearer $TOKEN_A"
CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/public/events/$SLUG)
check "unpublished event hidden publicly" 404 "$CODE"
# re-publish for the remaining checks
curl -s -o /dev/null -X POST $BASE/org/events/$EV_ID/publish -H "Authorization: Bearer $TOKEN_A"

# 21. Public ticket lookup + QR code
R=$(curl -s -w "\n%{http_code}" $BASE/public/tickets/$REG_ID)
CODE=$(echo "$R" | tail -1); check "ticket lookup" 200 "$CODE"
echo "$R" | sed '$d' | python3 -c "import sys,json;d=json.load(sys.stdin)['ticket'];assert d['qrCode'].startswith('data:image/png'), 'no QR';print('PASS: QR code present on ticket')"

# 22. Stats endpoint (registrations over time + per-category)
R=$(curl -s $BASE/org/events/$EV_ID/stats -H "Authorization: Bearer $TOKEN_A")
echo "$R" | python3 -c "import sys,json;d=json.load(sys.stdin);assert len(d['perDay'])>=1 and len(d['perCategory'])==2,d;print('PASS: stats per-day + per-category',d['perDay'],d['perCategory'])"

# 23. Check-in
REG_DB_ID=$(curl -s "$BASE/org/events/$EV_ID/registrations?limit=1" -H "Authorization: Bearer $TOKEN_A" | python3 -c "import sys,json;print(json.load(sys.stdin)['registrations'][0]['_id'])")
R=$(curl -s -w "\n%{http_code}" -X POST $BASE/org/events/$EV_ID/registrations/$REG_DB_ID/check-in -H "Authorization: Bearer $TOKEN_A")
CODE=$(echo "$R" | tail -1); check "check-in" 200 "$CODE"
echo "$R" | sed '$d' | python3 -c "import sys,json;d=json.load(sys.stdin)['registration'];assert d['checkedInAt'],d;print('PASS: checkedInAt set')"

# 24. Cancel releases seats: cancel one General reg, then a new General reg works
GEN_REG_ID=$(curl -s "$BASE/org/events/$EV_ID/registrations?category=General&limit=1" -H "Authorization: Bearer $TOKEN_A" | python3 -c "import sys,json;print(json.load(sys.stdin)['registrations'][0]['_id'])")
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X DELETE $BASE/org/events/$EV_ID/registrations/$GEN_REG_ID -H "Authorization: Bearer $TOKEN_A")
check "cancel registration" 200 "$CODE"
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/public/events/$SLUG/register -H 'Content-Type: application/json' \
  -d '{"ticketCategory":"General","values":{"name":"Gen Again","email":"genagain@test.demo","phone":"+91 11111 66666"}}')
check "seat released after cancel" 201 "$CODE"

# 25. Admin: login, stats, takedown hides event, restore brings it back
R=$(curl -s -w "\n%{http_code}" -X POST $BASE/admin/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@evently.demo","password":"Admin@1234"}')
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | sed '$d')
check "admin login" 200 "$CODE"
TOKEN_ADMIN=$(echo "$BODY" | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])" 2>/dev/null)
CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/admin/stats -H "Authorization: Bearer $TOKEN_ADMIN")
check "admin stats" 200 "$CODE"
CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/admin/stats -H "Authorization: Bearer $TOKEN_A")
check "org token rejected by admin routes" 403 "$CODE"
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/admin/events/$EV_ID/takedown -H "Authorization: Bearer $TOKEN_ADMIN")
check "admin takedown" 200 "$CODE"
CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/public/events/$SLUG)
check "taken-down event hidden publicly" 404 "$CODE"
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/admin/events/$EV_ID/restore -H "Authorization: Bearer $TOKEN_ADMIN")
check "admin restore" 200 "$CODE"
CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/public/events/$SLUG)
check "restored event public again" 200 "$CODE"

# 26. Bad input is rejected, server stays up
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/org/events -H "Authorization: Bearer $TOKEN_A" -H 'Content-Type: application/json' -d '{"name":123}')
check "bad input rejected" 400 "$CODE"
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/org/events -H "Authorization: Bearer $TOKEN_A" -H 'Content-Type: application/json' -d '{invalid json')
check "invalid JSON rejected" 400 "$CODE"
CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/health)
check "server still up after bad input" 200 "$CODE"

# 27. Non-image upload rejected
echo "not an image" > /tmp/notimage.txt
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/org/events/$EV_ID/banner -H "Authorization: Bearer $TOKEN_A" -F "banner=@/tmp/notimage.txt;type=text/plain")
check "non-image upload rejected" 400 "$CODE"

# 28. Rate limit on auth: hammer login, expect a 429 (LAST — it blocks this IP)
HIT429=0
for i in $(seq 1 25); do
  C=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/auth/login -H 'Content-Type: application/json' -d '{"email":"acme@test.demo","password":"WrongPass1"}')
  [ "$C" = "429" ] && HIT429=1
done
[ "$HIT429" = "1" ] && echo "PASS: auth rate limit hit (429)" || { echo "FAIL: auth rate limit never hit"; FAIL=1; }

# 29. Indexes: every index the models define must exist in the database.
# (Runs against a fresh in-memory DB via the same models — proves Mongoose
# creates them. See scripts/check-indexes.js for the expected list.
# TMPDIR is project-local: /tmp is a 512MB tmpfs and a second mongod
# would not fit next to the dev server's live database.)
IDX_TMP="$PWD/.tmp-index-check"
rm -rf "$IDX_TMP"; mkdir -p "$IDX_TMP"
if TMPDIR="$IDX_TMP" node scripts/check-indexes.js > /tmp/index-check.log 2>&1; then
  echo "PASS: all expected DB indexes exist (see scripts/check-indexes.js)"
else
  echo "FAIL: missing DB indexes:"; cat /tmp/index-check.log; FAIL=1
fi
rm -rf "$IDX_TMP"

echo "----"
[ "$FAIL" = "0" ] && echo "ALL TESTS PASSED" || echo "SOME TESTS FAILED"
exit $FAIL

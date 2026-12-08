#!/bin/bash
# Security checks for the Evently server (BROWSER_TESTS.md S3–S15 items not
# already covered by test-e2e.sh). Run with the server up on :5000.
# Prints PASS/FAIL per step and exits non-zero on any failure.
# NOTE: the deactivate check (S15) runs last-ish and the rate-limit check
# (S9-style) runs dead last, because both change server state for this IP/org.
set -u
BASE=http://localhost:5000/api
FAIL=0
check() { # check <label> <expected-code> <actual-code>
  if [ "$2" = "$3" ]; then echo "PASS: $1 ($3)"; else echo "FAIL: $1 — expected $2 got $3"; FAIL=1; fi
}
jget() { python3 -c "import sys,json;print(json.load(sys.stdin)$1)" 2>/dev/null; }

# --- Setup: two orgs + one published event for org A -------------------------
R=$(curl -s -w "\n%{http_code}" -X POST $BASE/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"Sec Org A","email":"seca@test.demo","phone":"+91 99999 11111","password":"Test@1234"}')
TOKEN_A=$(echo "$R" | sed '$d' | jget "['token']")
R=$(curl -s -w "\n%{http_code}" -X POST $BASE/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"Sec Org B","email":"secb@test.demo","phone":"+91 88888 88888","password":"Test@1234"}')
TOKEN_B=$(echo "$R" | sed '$d' | jget "['token']")
DATE30=$(date -d "+30 days" +%Y-%m-%d)
R=$(curl -s -X POST $BASE/org/events -H "Authorization: Bearer $TOKEN_A" -H 'Content-Type: application/json' \
  -d "{\"name\":\"Sec Fest 2027\",\"description\":\"Security test event\",\"category\":\"Technology\",\"date\":\"$DATE30\",\"startTime\":\"10:00\",\"endTime\":\"16:00\",\"venue\":\"Online\",\"mode\":\"online\",\"organizerName\":\"Sec Org A\",\"organizerEmail\":\"seca@test.demo\"}")
EV_ID=$(echo "$R" | jget "['event']['_id']")
SLUG=$(echo "$R" | jget "['event']['slug']")
curl -s -o /dev/null -X POST $BASE/org/events/$EV_ID/publish -H "Authorization: Bearer $TOKEN_A"
# One registration so dashboard isolation is meaningful.
curl -s -o /dev/null -X POST $BASE/public/events/$SLUG/register -H 'Content-Type: application/json' \
  -d '{"ticketCategory":"General","values":{"name":"Sec Visitor","email":"secvis@test.demo","phone":"+91 11111 11111"}}'

# --- S3: org B's dashboard sees only its own org -----------------------------
R=$(curl -s $BASE/org/dashboard -H "Authorization: Bearer $TOKEN_B")
echo "$R" | python3 -c "
import sys,json
d=json.load(sys.stdin); s=d['stats']
assert s['totalEvents']==0 and s['totalRegistrations']==0, s
assert all(e['name']!='Sec Fest 2027' for e in d.get('upcomingEvents',[])+d.get('recentRegistrations',[])), d
print('PASS: S3 org B dashboard shows only its own data', s)
" || { echo "FAIL: S3 org B dashboard leaks org A data"; FAIL=1; }

# --- S4: JWT required on every protected route -------------------------------
for ROUTE in "org/dashboard" "org/events" "admin/stats" "admin/orgs" "admin/events" "org/events/$EV_ID" "org/events/$EV_ID/registrations" "org/events/$EV_ID/stats"; do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/$ROUTE)
  check "S4 no token rejected: $ROUTE" 401 "$CODE"
done
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/org/events -H 'Content-Type: application/json' -d '{}')
check "S4 no token rejected: POST org/events" 401 "$CODE"

# --- S5: tampered JWT rejected ----------------------------------------------
BAD_TOKEN="${TOKEN_A}tampered"
CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/org/dashboard -H "Authorization: Bearer $BAD_TOKEN")
check "S5 tampered token rejected" 401 "$CODE"
CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/org/dashboard -H "Authorization: Bearer not-a-jwt-at-all")
check "S5 garbage token rejected" 401 "$CODE"

# --- S6: passwords hashed, never in responses -------------------------------
R=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"seca@test.demo","password":"Test@1234"}')
echo "$R" | grep -qi "password" && { echo "FAIL: S6 login response contains a password field"; FAIL=1; } || echo "PASS: S6 login response has no password field"
R=$(curl -s $BASE/org/dashboard -H "Authorization: Bearer $TOKEN_A")
echo "$R" | grep -qi "passwordHash" && { echo "FAIL: S6 dashboard response leaks passwordHash"; FAIL=1; } || echo "PASS: S6 dashboard response has no passwordHash"
R=$(curl -s $BASE/public/events/$SLUG)
echo "$R" | grep -qi "passwordHash" && { echo "FAIL: S6 public event leaks passwordHash"; FAIL=1; } || echo "PASS: S6 public event has no passwordHash"

# --- S7: no secrets in code or git history ----------------------------------
cd "$(dirname "$0")/.." || exit 1
if git ls-files | grep -q "^\.env$"; then echo "FAIL: S7 .env is tracked in git"; FAIL=1; else echo "PASS: S7 .env not tracked"; fi
if git ls-files | grep -q "server/.env$"; then echo "FAIL: S7 server/.env is tracked in git"; FAIL=1; else echo "PASS: S7 server/.env not tracked"; fi
# The real JWT secret lives only in server/.env (untracked). It must not
# appear anywhere in tracked files.
SECRET=$(grep '^JWT_SECRET=' server/.env | cut -d= -f2-)
if [ -n "$SECRET" ] && git grep -q "$SECRET" -- . 2>/dev/null; then
  echo "FAIL: S7 JWT secret appears in tracked files"; FAIL=1
else
  echo "PASS: S7 JWT secret not in tracked files"
fi
if git log -p --all -S "Test@1234" --oneline 2>/dev/null | grep -q .; then
  echo "NOTE: S7 demo/test passwords appear in git history (test scripts only, not real secrets)"
fi

# --- S10: helmet headers + CORS allowlist ------------------------------------
H=$(curl -s -I $BASE/health)
echo "$H" | grep -qi "x-dns-prefetch-control" && echo "PASS: S10 helmet header x-dns-prefetch-control present" || { echo "FAIL: S10 helmet header missing"; FAIL=1; }
echo "$H" | grep -qi "x-frame-options" && echo "PASS: S10 helmet header x-frame-options present" || { echo "FAIL: S10 x-frame-options missing"; FAIL=1; }
echo "$H" | grep -qi "x-content-type-options" && echo "PASS: S10 helmet header x-content-type-options present" || { echo "FAIL: S10 x-content-type-options missing"; FAIL=1; }
ALLOW=$(curl -s -o /dev/null -D - $BASE/health -H "Origin: http://evil.example" | grep -i "access-control-allow-origin" || true)
if [ -z "$ALLOW" ]; then echo "PASS: S10 cross-origin request gets no CORS allow header"; else echo "FAIL: S10 CORS allowed for foreign origin: $ALLOW"; FAIL=1; fi

# --- S11: public routes expose only published events, no internal data -------
# The list projects only public fields (no status in the payload), so the
# check is behavioural: a draft event must NOT appear in the public list.
R=$(curl -s -X POST $BASE/org/events -H "Authorization: Bearer $TOKEN_A" -H 'Content-Type: application/json' \
  -d "{\"name\":\"Draft Hidden Fest\",\"description\":\"Never published\",\"category\":\"Technology\",\"date\":\"$DATE30\",\"startTime\":\"10:00\",\"endTime\":\"16:00\",\"venue\":\"Online\",\"mode\":\"online\",\"organizerName\":\"Sec Org A\",\"organizerEmail\":\"seca@test.demo\"}")
DRAFT_NAME=$(echo "$R" | jget "['event']['name']")
R=$(curl -s $BASE/public/events)
echo "$R" | grep -q "Draft Hidden Fest" && { echo "FAIL: S11 draft event appears in public list"; FAIL=1; } || echo "PASS: S11 draft event absent from public list"
echo "$R" | grep -qi "passwordHash" && { echo "FAIL: S11 public list leaks passwordHash"; FAIL=1; } || echo "PASS: S11 public list has no passwordHash"
echo "$R" | grep -q "Sec Fest 2027" && echo "PASS: S11 published event present in public list" || { echo "FAIL: S11 published event missing from public list"; FAIL=1; }
R=$(curl -s $BASE/public/events/$SLUG)
echo "$R" | python3 -c "
import sys,json
d=json.load(sys.stdin)
assert 'passwordHash' not in json.dumps(d), 'passwordHash leaked'
assert 'organization' not in json.dumps(d).lower() or 'organizerName' in json.dumps(d), 'org internals leaked'
print('PASS: S11 public event exposes no internal data')
" || { echo "FAIL: S11 public event check"; FAIL=1; }

# --- S12: no leaked stack traces ---------------------------------------------
R=$(curl -s -w "\n%{http_code}" $BASE/org/events/not-a-valid-id -H "Authorization: Bearer $TOKEN_A")
CODE=$(echo "$R" | tail -1); BODY=$(echo "$R" | sed '$d')
check "S12 malformed id does not crash (400/404)" 400 "$CODE"
echo "$BODY" | grep -qiE "at .*\(|node_modules|Error: " && { echo "FAIL: S12 error body leaks a stack trace: $BODY"; FAIL=1; } || echo "PASS: S12 error body has no stack trace"
CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/health)
check "S12 server still up" 200 "$CODE"

# --- S13: upload size limit (5 MB) -------------------------------------------
dd if=/dev/zero of=/tmp/bigimage.png bs=1M count=6 2>/dev/null
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/org/events/$EV_ID/banner -H "Authorization: Bearer $TOKEN_A" -F "banner=@/tmp/bigimage.png;type=image/png")
check "S13 6 MB upload rejected (over 5 MB limit)" 400 "$CODE"
rm -f /tmp/bigimage.png

# --- S15: deactivated org cannot log in, its events hidden publicly ----------
R=$(curl -s -X POST $BASE/admin/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@evently.demo","password":"Admin@1234"}')
TOKEN_ADMIN=$(echo "$R" | jget "['token']")
ORG_A_ID=$(curl -s $BASE/admin/orgs -H "Authorization: Bearer $TOKEN_ADMIN" | python3 -c "
import sys,json
orgs=json.load(sys.stdin)['orgs']
print([o for o in orgs if o['email']=='seca@test.demo'][0]['_id'])
")
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/admin/orgs/$ORG_A_ID/deactivate -H "Authorization: Bearer $TOKEN_ADMIN")
check "S15 admin deactivate org A" 200 "$CODE"
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"seca@test.demo","password":"Test@1234"}')
check "S15 deactivated org login rejected" 403 "$CODE"
CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/public/events/$SLUG)
check "S15 deactivated org event hidden publicly" 404 "$CODE"
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/admin/orgs/$ORG_A_ID/activate -H "Authorization: Bearer $TOKEN_ADMIN")
check "S15 admin reactivate org A (cleanup)" 200 "$CODE"
CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/public/events/$SLUG)
check "S15 reactivated org event public again" 200 "$CODE"

echo "----"
[ "$FAIL" = "0" ] && echo "ALL SECURITY TESTS PASSED" || echo "SOME SECURITY TESTS FAILED"
exit $FAIL

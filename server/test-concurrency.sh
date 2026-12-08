#!/bin/bash
# Concurrency test: 20 parallel registrations race for the LAST seat of a
# 1-seat ticket category. Exactly 1 must succeed (201); the other 19 must
# get 409 Sold out. Any oversell (2+ successes) means the atomic seat
# reservation is broken.
# Run with the server up on :5000. Exits non-zero on failure.
set -u
BASE=http://localhost:5000/api
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# 1. Fresh org
R=$(curl -s -X POST $BASE/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"Race Org","email":"race@test.demo","phone":"+91 99999 33333","password":"Test@1234"}')
TOKEN=$(echo "$R" | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")

# 2. Event with a single 1-seat VIP category
DATE30=$(date -d "+30 days" +%Y-%m-%d)
R=$(curl -s -X POST $BASE/org/events -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"name\":\"Race Event\",\"date\":\"$DATE30\",\"mode\":\"online\"}")
EV_ID=$(echo "$R" | python3 -c "import sys,json;print(json.load(sys.stdin)['event']['_id'])")
SLUG=$(echo "$R" | python3 -c "import sys,json;print(json.load(sys.stdin)['event']['slug'])")
curl -s -X PUT $BASE/org/events/$EV_ID -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"tickets":[{"name":"VIP","description":"Only seat","quantity":1}]}' > /dev/null
curl -s -X POST $BASE/org/events/$EV_ID/publish -H "Authorization: Bearer $TOKEN" > /dev/null

# 3. Fire 20 parallel registrations
for i in $(seq 1 20); do
  (
    CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/public/events/$SLUG/register \
      -H 'Content-Type: application/json' \
      -d "{\"ticketCategory\":\"VIP\",\"values\":{\"name\":\"Racer $i\",\"email\":\"racer$i@test.demo\",\"phone\":\"+91 11111 000$i\"}}")
    echo "$CODE" >> "$TMP/codes.txt"
  ) &
done
wait

OK=$(grep -c "^201$" "$TMP/codes.txt" || true)
SOLDOUT=$(grep -c "^409$" "$TMP/codes.txt" || true)
OTHER=$(grep -vc -e "^201$" -e "^409$" "$TMP/codes.txt" || true)
echo "201 (success): $OK | 409 (sold out): $SOLDOUT | other: $OTHER"

# 4. Verify the stored state agrees: exactly 1 registration, 0 remaining
REGS=$(curl -s "$BASE/org/events/$EV_ID/registrations" -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json;print(json.load(sys.stdin)['total'])")
REM=$(curl -s $BASE/public/events/$SLUG | python3 -c "import sys,json;d=json.load(sys.stdin);print(d['availability']['tickets'][0]['remaining'])")
echo "registrations in DB: $REGS | remaining seats: $REM"

FAIL=0
[ "$OK" = "1" ] || { echo "FAIL: expected exactly 1 success, got $OK"; FAIL=1; }
[ "$SOLDOUT" = "19" ] || { echo "FAIL: expected 19 sold-out, got $SOLDOUT"; FAIL=1; }
[ "$OTHER" = "0" ] || { echo "FAIL: $OTHER unexpected status codes"; FAIL=1; }
[ "$REGS" = "1" ] || { echo "FAIL: expected 1 registration in DB, got $REGS"; FAIL=1; }
[ "$REM" = "0" ] || { echo "FAIL: expected 0 remaining seats, got $REM"; FAIL=1; }

[ "$FAIL" = "0" ] && echo "CONCURRENCY TEST PASSED — no oversell" || echo "CONCURRENCY TEST FAILED"
exit $FAIL

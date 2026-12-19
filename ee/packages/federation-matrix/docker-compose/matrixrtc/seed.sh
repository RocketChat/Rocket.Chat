#!/usr/bin/env bash
# Creates alice on rc1 and carol on rc2, opens a federated DM between them from rc1, has carol
# accept it on rc2, and checks one message arrives in each direction. Safe to re-run: existing
# users and the existing DM are reused.
#
# Usage: ./seed.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# shellcheck source=seed-lib.sh
source ./seed-lib.sh

require_federation "$RC1" "$RC2"

log "logging in as admin on both servers"
RC1_ADMIN="$(login "$RC1" "$ADMIN_USER" "$ADMIN_PASS")"
RC2_ADMIN="$(login "$RC2" "$ADMIN_USER" "$ADMIN_PASS")"

ensure_user "$RC1" "$RC1_ADMIN" "$ALICE_USER" "$ALICE_PASS" 'Alice (rc1)'
ensure_user "$RC2" "$RC2_ADMIN" "$CAROL_USER" "$CAROL_PASS" 'Carol (rc2)'

ALICE="$(login "$RC1" "$ALICE_USER" "$ALICE_PASS")"
CAROL="$(login "$RC2" "$CAROL_USER" "$CAROL_PASS")"

CAROL_MXID="@$CAROL_USER:rc2"
ALICE_MXID="@$ALICE_USER:rc1"

log "alice creates a DM with $CAROL_MXID on rc1"
res="$(api "$RC1" "$ALICE" POST dm.create "$(jq -nc --arg u "$CAROL_MXID" '{username: $u}')")"
RC1_RID="$(jq -er '.room._id' <<<"$res")" || fail "dm.create: $res"

res="$(api "$RC1" "$ALICE" GET "rooms.info?roomId=$RC1_RID")"
jq -e '.room.federated == true' <<<"$res" >/dev/null || fail "room $RC1_RID on rc1 is not federated: $res"
MRID="$(jq -er '.room.federation.mrid' <<<"$res")" || fail "no federation.mrid on $RC1_RID: $res"
log "rc1 room $RC1_RID  matrix room $MRID"

find_rc2_room() {
	RC2_RID="$(api "$RC2" "$CAROL" GET rooms.get | jq -r --arg m "$MRID" '.update[]? | select(.federation.mrid == $m) | ._id' | head -1)"
	[[ -n "$RC2_RID" ]]
}
retry "the DM reaching rc2" 30 find_rc2_room
log "rc2 room $RC2_RID"

res="$(api "$RC2" "$CAROL" GET "subscriptions.getOne?roomId=$RC2_RID")"
# A joined subscription carries no status; a missing subscription is a failure, not a join.
SUB_STATUS="$(jq -er 'if .subscription then (.subscription.status // "JOINED") else empty end' <<<"$res")" || fail "carol has no subscription on rc2 room $RC2_RID: $res"
if [[ "$SUB_STATUS" == "INVITED" ]]; then
	log "carol accepts the invite on rc2"
	res="$(api "$RC2" "$CAROL" POST rooms.invite "$(jq -nc --arg r "$RC2_RID" '{roomId: $r, action: "accept"}')")"
	jq -e '.success == true' <<<"$res" >/dev/null || fail "rooms.invite accept: $res"
else
	log "carol's subscription on rc2 is $SUB_STATUS"
fi

# rc1 records the accepted invite as a "user joined" system message, the latest one when carol has just accepted.
carol_joined_on_rc1() {
	api "$RC1" "$ALICE" GET "dm.history?roomId=$RC1_RID&count=100" |
		jq -e --arg u "$CAROL_MXID" '.messages[]? | select(.t == "uj" and .u.username == $u)' >/dev/null
}
if [[ "$SUB_STATUS" == "INVITED" ]]; then
	retry "carol's join reaching rc1" 30 carol_joined_on_rc1
fi
log "carol is a member of the DM on rc1"

send() {
	local base="$1" auth="$2" rid="$3" text="$4" res
	res="$(api "$base" "$auth" POST chat.sendMessage "$(jq -nc --arg r "$rid" --arg t "$text" '{message: {rid: $r, msg: $t}}')")"
	jq -e '.success == true' <<<"$res" >/dev/null || fail "chat.sendMessage on $base: $res"
}

has_message() {
	local base="$1" auth="$2" rid="$3" text="$4"
	api "$base" "$auth" GET "dm.history?roomId=$rid&count=50" |
		jq -e --arg t "$text" '.messages[]? | select(.msg == $t)' >/dev/null
}

STAMP="$(date '+%Y-%m-%dT%H:%M:%S')"

MSG1="hello carol, from alice@rc1 ($STAMP)"
log "alice -> carol: $MSG1"
send "$RC1" "$ALICE" "$RC1_RID" "$MSG1"
retry "alice's message reaching rc2" 30 has_message "$RC2" "$CAROL" "$RC2_RID" "$MSG1"
log "arrived on rc2"

MSG2="hello alice, from carol@rc2 ($STAMP)"
log "carol -> alice: $MSG2"
send "$RC2" "$CAROL" "$RC2_RID" "$MSG2"
retry "carol's message reaching rc1" 30 has_message "$RC1" "$ALICE" "$RC1_RID" "$MSG2"
log "arrived on rc1"

cat <<INFO

Federated DM ready.
  rc1  https://rc1  $ALICE_USER / $ALICE_PASS   ($ALICE_MXID)  room $RC1_RID
  rc2  https://rc2  $CAROL_USER / $CAROL_PASS   ($CAROL_MXID)  room $RC2_RID
  matrix room $MRID
INFO

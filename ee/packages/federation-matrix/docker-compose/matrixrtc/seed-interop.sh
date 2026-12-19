#!/usr/bin/env bash
# Puts an Element user, elena@hs1, in federated rooms with the Rocket.Chat users of seed.sh, created
# from hs1 the way an Element user would create them:
#   - a DM between elena@hs1 and alice@rc1;
#   - a private room, #matrixrtc-interop:hs1, with elena@hs1, alice@rc1 and carol@rc2.
# alice and carol accept the invites on their own servers, and one message crosses each way in each
# room. Both rooms are unencrypted, since calls in federated rooms are, and every member may send call
# memberships (`org.matrix.msc3401.call.member` at power 0), as in rooms Element creates. Safe to
# re-run: the user and the rooms are reused.
#
# Usage: ./seed-interop.sh            (after ./up.sh --interop)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

SEED_TAG=seed-interop
# shellcheck source=seed-lib.sh
source ./seed-lib.sh

HS1=https://hs1
# Registered by the hs1 container (password = username).
HS1_ADMIN_USER=admin
HS1_ADMIN_PASS=admin
# Test fixture, local environment only.
ELENA_USER=elena
ELENA_PASS='Elena-MatrixRTC-3'
ELENA_MXID="@$ELENA_USER:hs1"
ALICE_MXID="@$ALICE_USER:rc1"
CAROL_MXID="@$CAROL_USER:rc2"
GROUP_ALIAS_NAME=matrixrtc-interop
GROUP_ALIAS="#$GROUP_ALIAS_NAME:hs1"

# mx <access token or ""> <METHOD> <path under /_matrix, or _synapse/...> [json body]
mx() {
	local token="$1" method="$2" path="$3" body="${4:-}"
	local args=(-sS --max-time 30 --cacert "$CA_CERT" -X "$method" -H 'Content-Type: application/json')
	if [[ -n "$token" ]]; then
		args+=(-H "Authorization: Bearer $token")
	fi
	if [[ -n "$body" ]]; then
		args+=(--data "$body")
	fi
	if [[ "$path" != _synapse/* ]]; then
		path="_matrix/$path"
	fi
	curl "${args[@]}" "$HS1/$path"
}

urlencode() { jq -rn --arg v "$1" '$v | @uri'; }

# A fixed device id, so re-runs reuse one device instead of adding one per run.
mx_login() {
	local user="$1" pass="$2" res
	res="$(mx '' POST client/v3/login "$(jq -nc --arg u "$user" --arg p "$pass" \
		'{type: "m.login.password", identifier: {type: "m.id.user", user: $u}, password: $p, device_id: "SEEDINTEROP"}')")"
	jq -er '.access_token' <<<"$res" || fail "login $user on hs1: $res"
}

ensure_hs1_user() {
	local admin="$1" mxid="$2" pass="$3" name="$4" res
	res="$(mx "$admin" GET "client/v3/profile/$(urlencode "$mxid")")"
	if jq -e '.displayname' <<<"$res" >/dev/null 2>&1; then
		log "$mxid already exists"
		return
	fi
	res="$(mx "$admin" PUT "_synapse/admin/v2/users/$(urlencode "$mxid")" "$(jq -nc --arg p "$pass" --arg n "$name" \
		'{password: $p, displayname: $n, admin: false}')")"
	jq -e '.name' <<<"$res" >/dev/null || fail "creating $mxid: $res"
	log "created $mxid"
}

# Synapse's defaults plus call memberships at 0, as Element Web creates rooms.
POWER_LEVELS='{
	"events": {
		"m.room.avatar": 50,
		"m.room.canonical_alias": 50,
		"m.room.encryption": 100,
		"m.room.history_visibility": 100,
		"m.room.name": 50,
		"m.room.power_levels": 100,
		"m.room.server_acl": 100,
		"m.room.tombstone": 100,
		"org.matrix.msc3401.call.member": 0
	}
}'

is_joined_on_hs1() {
	local token="$1" room="$2" mxid="$3"
	mx "$token" GET "client/v3/rooms/$(urlencode "$room")/joined_members" | jq -e --arg u "$mxid" '.joined[$u]' >/dev/null
}

# ensure_invited <token> <room> <is_direct true|false> <mxid...>: invites whoever is neither joined
# nor invited, the first time or after they left. Sent as the member event itself, since the invite
# endpoint can't flag a DM invite (`is_direct`).
ensure_invited() {
	local token="$1" room="$2" direct="$3" mxid res
	shift 3
	for mxid in "$@"; do
		if is_joined_on_hs1 "$token" "$room" "$mxid"; then
			continue
		fi
		res="$(mx "$token" GET "client/v3/rooms/$(urlencode "$room")/state/m.room.member/$(urlencode "$mxid")")"
		if [[ "$(jq -r '.membership // ""' <<<"$res")" == invite ]]; then
			continue
		fi
		res="$(mx "$token" PUT "client/v3/rooms/$(urlencode "$room")/state/m.room.member/$(urlencode "$mxid")" \
			"$(jq -nc --argjson d "$direct" '{membership: "invite", is_direct: $d}')")"
		jq -e 'has("errcode") | not' <<<"$res" >/dev/null || fail "inviting $mxid to $room: $res"
		log "invited $mxid to $room"
	done
}

find_or_create_dm() {
	local token="$1" res room
	res="$(mx "$token" GET "client/v3/user/$(urlencode "$ELENA_MXID")/account_data/m.direct")"
	room="$(jq -r --arg u "$ALICE_MXID" '.[$u][0] // ""' <<<"$res" 2>/dev/null || true)"
	if [[ -n "$room" ]] && is_joined_on_hs1 "$token" "$room" "$ELENA_MXID"; then
		echo "$room"
		return
	fi
	# Invited afterwards (ensure_invited), so a failed invite leaves a room the next run reuses.
	res="$(mx "$token" POST client/v3/createRoom "$(jq -nc --argjson pl "$POWER_LEVELS" \
		'{preset: "trusted_private_chat", is_direct: true, power_level_content_override: $pl}')")"
	room="$(jq -er '.room_id' <<<"$res")" || fail "createRoom (DM): $res"
	# What makes Element list the room as a DM with alice.
	res="$(mx "$token" PUT "client/v3/user/$(urlencode "$ELENA_MXID")/account_data/m.direct" \
		"$(jq -nc --arg u "$ALICE_MXID" --arg r "$room" '{($u): [$r]}')")"
	jq -e 'has("errcode") | not' <<<"$res" >/dev/null || fail "m.direct: $res"
	echo "$room"
}

find_or_create_group() {
	local token="$1" res room
	res="$(mx "$token" GET "client/v3/directory/room/$(urlencode "$GROUP_ALIAS")")"
	room="$(jq -r '.room_id // ""' <<<"$res")"
	if [[ -n "$room" ]]; then
		echo "$room"
		return
	fi
	res="$(mx "$token" POST client/v3/createRoom "$(jq -nc --arg alias "$GROUP_ALIAS_NAME" --argjson pl "$POWER_LEVELS" \
		'{preset: "private_chat", name: "MatrixRTC interop", room_alias_name: $alias, power_level_content_override: $pl}')")"
	jq -er '.room_id' <<<"$res" || fail "createRoom (group): $res"
}

# rc_room_for <base> <auth> <matrix room id>: the Rocket.Chat room mirroring it, once the invite arrived.
rc_room_for() {
	local base="$1" auth="$2" mrid="$3"
	api "$base" "$auth" GET rooms.get | jq -r --arg m "$mrid" '.update[]? | select(.federation.mrid == $m) | ._id' | head -1
}

accept_on_rc() {
	local base="$1" auth="$2" mrid="$3" who="$4" rid="" i status res
	for ((i = 1; i <= 30; i++)); do
		rid="$(rc_room_for "$base" "$auth" "$mrid")"
		[[ -n "$rid" ]] && break
		sleep 2
	done
	[[ -n "$rid" ]] || fail "the invite to $mrid never reached $who on $base"
	status="$(api "$base" "$auth" GET "subscriptions.getOne?roomId=$rid" | jq -r '.subscription.status // "JOINED"')"
	if [[ "$status" == INVITED ]]; then
		res="$(api "$base" "$auth" POST rooms.invite "$(jq -nc --arg r "$rid" '{roomId: $r, action: "accept"}')")"
		jq -e '.success == true' <<<"$res" >/dev/null || fail "$who accepting $mrid: $res"
		log "$who accepted the invite on $base" >&2
	fi
	echo "$rid"
}

# rc_has_message <base> <auth> <rid> <text>: through the history endpoint of the room's type.
rc_has_message() {
	local base="$1" auth="$2" rid="$3" text="$4" type endpoint
	type="$(api "$base" "$auth" GET "rooms.info?roomId=$rid" | jq -r '.room.t')"
	case "$type" in
		d) endpoint=dm.history ;;
		p) endpoint=groups.history ;;
		*) endpoint=channels.history ;;
	esac
	api "$base" "$auth" GET "$endpoint?roomId=$rid&count=50" | jq -e --arg t "$text" '.messages[]? | select(.msg == $t)' >/dev/null
}

hs1_has_message() {
	local token="$1" room="$2" text="$3"
	mx "$token" GET "client/v3/rooms/$(urlencode "$room")/messages?dir=b&limit=50" |
		jq -e --arg t "$text" '.chunk[]? | select(.content.body == $t)' >/dev/null
}

hs1_send() {
	local token="$1" room="$2" text="$3" res
	res="$(mx "$token" PUT "client/v3/rooms/$(urlencode "$room")/send/m.room.message/seed$(date +%s)$RANDOM" \
		"$(jq -nc --arg t "$text" '{msgtype: "m.text", body: $t}')")"
	jq -e '.event_id' <<<"$res" >/dev/null || fail "sending to $room on hs1: $res"
}

rc_send() {
	local base="$1" auth="$2" rid="$3" text="$4" res
	res="$(api "$base" "$auth" POST chat.sendMessage "$(jq -nc --arg r "$rid" --arg t "$text" '{message: {rid: $r, msg: $t}}')")"
	jq -e '.success == true' <<<"$res" >/dev/null || fail "chat.sendMessage on $base: $res"
}

curl -fsS --max-time 10 --cacert "$CA_CERT" -o /dev/null "$HS1/_matrix/client/versions" ||
	fail "hs1 is not up; start the environment with ./up.sh --interop"
require_federation "$RC1" "$RC2"

log "rocket.chat users"
RC1_ADMIN="$(login "$RC1" "$ADMIN_USER" "$ADMIN_PASS")"
RC2_ADMIN="$(login "$RC2" "$ADMIN_USER" "$ADMIN_PASS")"
ensure_user "$RC1" "$RC1_ADMIN" "$ALICE_USER" "$ALICE_PASS" 'Alice (rc1)'
ensure_user "$RC2" "$RC2_ADMIN" "$CAROL_USER" "$CAROL_PASS" 'Carol (rc2)'
ALICE="$(login "$RC1" "$ALICE_USER" "$ALICE_PASS")"
CAROL="$(login "$RC2" "$CAROL_USER" "$CAROL_PASS")"

log "element user"
HS1_ADMIN="$(mx_login "$HS1_ADMIN_USER" "$HS1_ADMIN_PASS")"
ensure_hs1_user "$HS1_ADMIN" "$ELENA_MXID" "$ELENA_PASS" 'Elena (hs1)'
ELENA="$(mx_login "$ELENA_USER" "$ELENA_PASS")"

DM_ROOM="$(find_or_create_dm "$ELENA")"
log "DM $DM_ROOM"
ensure_invited "$ELENA" "$DM_ROOM" true "$ALICE_MXID"
GROUP_ROOM="$(find_or_create_group "$ELENA")"
log "room $GROUP_ALIAS $GROUP_ROOM"
ensure_invited "$ELENA" "$GROUP_ROOM" false "$ALICE_MXID" "$CAROL_MXID"

DM_RC1="$(accept_on_rc "$RC1" "$ALICE" "$DM_ROOM" alice)"
GROUP_RC1="$(accept_on_rc "$RC1" "$ALICE" "$GROUP_ROOM" alice)"
GROUP_RC2="$(accept_on_rc "$RC2" "$CAROL" "$GROUP_ROOM" carol)"

retry "alice joining the DM on hs1" 30 is_joined_on_hs1 "$ELENA" "$DM_ROOM" "$ALICE_MXID"
retry "alice joining the room on hs1" 30 is_joined_on_hs1 "$ELENA" "$GROUP_ROOM" "$ALICE_MXID"
retry "carol joining the room on hs1" 30 is_joined_on_hs1 "$ELENA" "$GROUP_ROOM" "$CAROL_MXID"
log "alice and carol are members on hs1"

STAMP="$(date '+%Y-%m-%dT%H:%M:%S')"

MSG="hello alice, from elena@hs1 ($STAMP)"
hs1_send "$ELENA" "$DM_ROOM" "$MSG"
retry "elena's DM message reaching rc1" 30 rc_has_message "$RC1" "$ALICE" "$DM_RC1" "$MSG"
MSG="hello elena, from alice@rc1 ($STAMP)"
rc_send "$RC1" "$ALICE" "$DM_RC1" "$MSG"
retry "alice's DM message reaching hs1" 30 hs1_has_message "$ELENA" "$DM_ROOM" "$MSG"
log "DM messages crossed both ways"

MSG="hello everyone, from elena@hs1 ($STAMP)"
hs1_send "$ELENA" "$GROUP_ROOM" "$MSG"
retry "elena's message reaching rc1" 30 rc_has_message "$RC1" "$ALICE" "$GROUP_RC1" "$MSG"
retry "elena's message reaching rc2" 30 rc_has_message "$RC2" "$CAROL" "$GROUP_RC2" "$MSG"
MSG="hello everyone, from carol@rc2 ($STAMP)"
rc_send "$RC2" "$CAROL" "$GROUP_RC2" "$MSG"
retry "carol's message reaching hs1" 30 hs1_has_message "$ELENA" "$GROUP_ROOM" "$MSG"
log "room messages crossed both ways"

cat <<INFO

Interop rooms ready.
  element  https://element  $ELENA_USER / $ELENA_PASS   ($ELENA_MXID)
  DM       $DM_ROOM   rc1 room $DM_RC1
  room     $GROUP_ALIAS $GROUP_ROOM   rc1 room $GROUP_RC1   rc2 room $GROUP_RC2
INFO

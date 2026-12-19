#!/usr/bin/env bash
# Fixtures and helpers shared by seed.sh and seed-interop.sh; sourced, never run. Expects the
# caller's working directory to be this script's directory (for .env).

# Test fixtures, local environment only (the server's password policy wants 14+ mixed chars).
ADMIN_USER=admin
ADMIN_PASS=admin
ALICE_USER=alice
ALICE_PASS='Alice-MatrixRTC-1'
CAROL_USER=carol
CAROL_PASS='Carol-MatrixRTC-2'

RC1=https://rc1
RC2=https://rc2
CA_CERT="$(grep -E '^CERTS_DIR=' .env | tail -1 | cut -d= -f2-)/ca/rootCA.crt"

SEED_TAG="${SEED_TAG:-seed}"
log() { printf '[%s] %s\n' "$SEED_TAG" "$*"; }
fail() { printf '[%s] FAILED: %s\n' "$SEED_TAG" "$*" >&2; exit 1; }

# api <base> <auth "uid:token" or ""> <METHOD> <path> [json body]
api() {
	local base="$1" auth="$2" method="$3" path="$4" body="${5:-}"
	local args=(-sS --max-time 30 --cacert "$CA_CERT" -X "$method" -H 'Content-Type: application/json')
	if [[ -n "$auth" ]]; then
		args+=(-H "X-User-Id: ${auth%%:*}" -H "X-Auth-Token: ${auth#*:}")
	fi
	if [[ -n "$body" ]]; then
		args+=(--data "$body")
	fi
	curl "${args[@]}" "$base/api/v1/$path"
}

login() {
	local base="$1" user="$2" pass="$3" res
	res="$(api "$base" '' POST login "$(jq -nc --arg u "$user" --arg p "$pass" '{user: $u, password: $p}')")"
	jq -er '.data | select(.userId and .authToken) | "\(.userId):\(.authToken)"' <<<"$res" || fail "login $user on $base: $res"
}

ensure_user() {
	local base="$1" admin="$2" user="$3" pass="$4" name="$5" res
	res="$(api "$base" "$admin" GET "users.info?username=$user")"
	if jq -e '.success == true' <<<"$res" >/dev/null; then
		log "$user already exists on $base"
		return
	fi
	res="$(api "$base" "$admin" POST users.create "$(jq -nc --arg u "$user" --arg p "$pass" --arg n "$name" \
		'{username: $u, password: $p, name: $n, email: "\($u)@\($u).test", verified: false, requirePasswordChange: false, sendWelcomeEmail: false}')")"
	jq -e '.success == true' <<<"$res" >/dev/null || fail "users.create $user on $base: $res"
	log "created $user on $base"
}

# retry <description> <attempts> <command...>: runs the command every 2s until it succeeds.
retry() {
	local what="$1" attempts="$2" i
	shift 2
	for ((i = 1; i <= attempts; i++)); do
		if "$@"; then
			return 0
		fi
		sleep 2
	done
	fail "$what (gave up after $attempts attempts)"
}

# Federation and the LiveKit provider are enterprise modules: an expired or missing licence turns them off.
require_federation() {
	local base code
	for base in "$@"; do
		code="$(curl -s --max-time 10 -o /dev/null -w '%{http_code}' --cacert "$CA_CERT" "$base/_matrix/federation/v1/version" || true)"
		[[ "$code" == 200 ]] || fail "federation is not active on $base (HTTP $code); an expired or missing licence is the usual cause"
	done
}

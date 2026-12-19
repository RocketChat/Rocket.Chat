#!/usr/bin/env bash
# Creates (or completes) the gitignored .env next to this script.
#
# Licences and signing keys are copied from the .env of a matrix-homeserver-local checkout,
# whose traefik/certs directory also provides the TLS certificates. LiveKit key pairs are
# generated once. Variables already present in .env are kept, so re-running is safe.
# Values are never printed.
#
# Usage: ./init-env.sh [path/to/matrix-homeserver-local]
#        (default: $MATRIX_LOCAL_DIR, else ~/Projects/matrix-homeserver-local)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$SCRIPT_DIR/.env"
SRC_DIR="${1:-${MATRIX_LOCAL_DIR:-$HOME/Projects/matrix-homeserver-local}}"
SRC_ENV="$SRC_DIR/.env"
CERTS_DIR="$SRC_DIR/traefik/certs"

[[ -f "$SRC_ENV" ]] || { echo "not found: $SRC_ENV" >&2; exit 1; }
# Compose reads CERTS_DIR from this directory, so a relative checkout path is made absolute.
SRC_DIR="$(cd "$SRC_DIR" && pwd)"
SRC_ENV="$SRC_DIR/.env"
CERTS_DIR="$SRC_DIR/traefik/certs"
for f in ca/rootCA.crt rc1.pem rc1-key.pem rc2.pem rc2-key.pem hs1.pem hs1-key.pem element.pem element-key.pem; do
	[[ -f "$CERTS_DIR/$f" ]] || { echo "missing certificate: $CERTS_DIR/$f" >&2; exit 1; }
done

umask 077
touch "$ENV_FILE"
chmod 600 "$ENV_FILE"

has_var() { grep -qE "^$1=.+" "$ENV_FILE"; }

set_var() {
	local name="$1" value="$2"
	if has_var "$name"; then
		echo "  kept      $name"
		return
	fi
	# Drop an empty placeholder line before appending the value.
	if grep -qE "^$name=" "$ENV_FILE"; then
		grep -vE "^$name=" "$ENV_FILE" > "$ENV_FILE.tmp" || true
		mv "$ENV_FILE.tmp" "$ENV_FILE"
	fi
	# A hand-edited .env may lack its final newline, which would join this assignment to the last one.
	if [[ -s "$ENV_FILE" && -n "$(tail -c1 "$ENV_FILE")" ]]; then
		echo >> "$ENV_FILE"
	fi
	printf '%s=%s\n' "$name" "$value" >> "$ENV_FILE"
	echo "  set       $name"
}

# For values that follow from this run's arguments: a different checkout replaces the one recorded.
replace_var() {
	local name="$1" value="$2"
	if grep -qxF "$name=$value" "$ENV_FILE"; then
		echo "  kept      $name"
		return
	fi
	grep -vE "^$name=" "$ENV_FILE" > "$ENV_FILE.tmp" || true
	mv "$ENV_FILE.tmp" "$ENV_FILE"
	set_var "$name" "$value"
}

copy_var() {
	local name="$1" value
	if has_var "$name"; then
		echo "  kept      $name"
		return
	fi
	value="$(grep -E "^$name=" "$SRC_ENV" | tail -1 | cut -d= -f2- || true)"
	[[ -n "$value" ]] || { echo "  MISSING   $name (not set in $SRC_ENV)" >&2; return 1; }
	set_var "$name" "$value"
}

echo "Writing $ENV_FILE"
replace_var CERTS_DIR "$CERTS_DIR"
set_var RC_IMAGE "rocketchat/rocket.chat:matrixrtc-poc"
copy_var ENTERPRISE_LICENSE_RC1
copy_var ENTERPRISE_LICENSE_RC2
copy_var MATRIX_SIGNING_KEY_RC1
copy_var MATRIX_SIGNING_KEY_RC2
# Hex only, so the values need no quoting inside LiveKit's YAML config. Generated into variables first, so a failing
# openssl stops the script instead of writing a broken value.
set_livekit_keys() {
	local n="$1" prefix="$2" key secret
	key="$prefix$(openssl rand -hex 6)"
	secret="$(openssl rand -hex 24)"
	set_var "LIVEKIT${n}_API_KEY" "$key"
	set_var "LIVEKIT${n}_API_SECRET" "$secret"
}
set_livekit_keys 1 APIrc1
set_livekit_keys 2 APIrc2
set_livekit_keys 3 APIhs1

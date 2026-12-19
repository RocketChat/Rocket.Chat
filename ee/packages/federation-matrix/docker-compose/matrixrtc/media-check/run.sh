#!/usr/bin/env bash
# Runs media-check.mts with Node trusting the environment's mkcert CA, which its REST and Matrix
# calls need. Every argument is passed on; ./run.sh --help lists them.
#
# Usage: ./media-check/run.sh --mode compatibility --scenario rc1-rc2 --scenario rc1-hs1

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$HERE/../.env"

[[ -f "$ENV_FILE" ]] || { echo "no $ENV_FILE; run ./init-env.sh first" >&2; exit 1; }
CERTS_DIR="$(grep -E '^CERTS_DIR=' "$ENV_FILE" | tail -1 | cut -d= -f2-)"
export NODE_EXTRA_CA_CERTS="$CERTS_DIR/ca/rootCA.crt"

# TypeScript runs as is from Node 22.18 on.
NODE="${NODE:-node}"
if ! "$NODE" -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 18) ? 0 : 1)'; then
	echo "$NODE is $("$NODE" --version); media-check needs Node 22.18 or later (set NODE=/path/to/node)" >&2
	exit 1
fi

exec "$NODE" "$HERE/media-check.mts" "$@"

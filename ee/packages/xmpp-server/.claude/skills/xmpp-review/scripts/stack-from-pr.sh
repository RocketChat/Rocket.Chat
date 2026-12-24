#!/usr/bin/env bash
# Runs the Openfire e2e stack on a pull request's code, from a worktree made by pr-worktree.sh:
# Rocket.Chat and the public services from the PR's CI images, and the worktree's own
# xmpp-server package compiled and mounted into the local xmpp-server-service image.
#
#   stack-from-pr.sh <worktree> <pr number> up            start the stack
#   stack-from-pr.sh <worktree> <pr number> debug         restart xmpp-server-service at LOG_LEVEL=debug
#   stack-from-pr.sh <worktree> <pr number> test <files>  run e2e spec files (paths relative to the package)
#   stack-from-pr.sh <worktree> <pr number> down          stop it, drop its volumes and the images it pulled
#
# Needs ENTERPRISE_LICENSE (environment or the worktree package's .env), the image
# rc-xmpp-stack/xmpp-server-service:local from an earlier `yarn test:e2e:stack`, and free ports.
# XMPP_STACK_ROOT_URL must be the URL the license names; it defaults to http://localhost:3000.
set -euo pipefail

if [[ $# -lt 3 ]]; then
	sed -n '2,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//' >&2
	exit 1
fi
WORKTREE="$(cd "$1" && pwd)"
PR=$2
MODE=$3
shift 3

PKG="$WORKTREE/ee/packages/xmpp-server"
TAG="pr$PR"
PUBLIC_IMAGES=(rocket.chat authorization-service presence-service account-service ddp-streamer-service)
SERVICE_IMAGE=rc-xmpp-stack/xmpp-server-service
DEBUG_FILE="$PKG/docker-compose.review-debug.yml"

export XMPP_STACK_TAG="$TAG"
export XMPP_STACK_ROOT_URL="${XMPP_STACK_ROOT_URL:-http://localhost:3000}"
export XMPP_STACK_RC_PORT="${XMPP_STACK_RC_PORT:-3000}"
export XMPP_STACK_SERVICE_PORT="${XMPP_STACK_SERVICE_PORT:-3039}"
export XMPP_STACK_DDP_PORT="${XMPP_STACK_DDP_PORT:-4000}"
export XMPP_STACK_OPENFIRE_C2S_PORT="${XMPP_STACK_OPENFIRE_C2S_PORT:-5222}"
export XMPP_STACK_OPENFIRE_ADMIN_PORT="${XMPP_STACK_OPENFIRE_ADMIN_PORT:-9090}"

COMPOSE=(docker compose -f "$PKG/docker-compose.test.yml" -f "$PKG/docker-compose.dev.yml")
if [[ -f "$DEBUG_FILE" ]]; then
	COMPOSE+=(-f "$DEBUG_FILE")
fi

log() { echo "[stack-from-pr] $*" >&2; }

wait_for() {
	local url=$1 elapsed=0
	until curl -fsS -o /dev/null "$url" 2>/dev/null; do
		if ((elapsed >= 300)); then
			log "$url did not answer within 300s"
			return 1
		fi
		sleep 5
		elapsed=$((elapsed + 5))
	done
}

container() { "${COMPOSE[@]}" ps --quiet "$1"; }

case "$MODE" in
up)
	if [[ -z "${ENTERPRISE_LICENSE:-}" ]] && ! grep -qs '^ENTERPRISE_LICENSE=.' "$PKG/.env"; then
		log "ENTERPRISE_LICENSE is not set; export it or put it in $PKG/.env"
		exit 1
	fi
	if ! docker image inspect "$SERVICE_IMAGE:local" >/dev/null 2>&1; then
		log "No $SERVICE_IMAGE:local image; run 'yarn test:e2e:stack --no-test' once in a checkout to build it"
		exit 1
	fi

	log "Pulling the CI images of PR $PR"
	for image in "${PUBLIC_IMAGES[@]}"; do
		docker pull --quiet "ghcr.io/rocketchat/$image:pr-$PR" >/dev/null
		docker tag "ghcr.io/rocketchat/$image:pr-$PR" "rc-xmpp-stack/$image:$TAG"
	done
	docker tag "$SERVICE_IMAGE:local" "$SERVICE_IMAGE:$TAG"

	log "Compiling the worktree's xmpp-server package"
	(cd "$PKG" && rm -rf dist && "$WORKTREE/node_modules/.bin/tsc" -p tsconfig.build.json)

	log "Starting the stack"
	"${COMPOSE[@]}" up -d --no-build >/dev/null 2>&1
	wait_for "http://localhost:$XMPP_STACK_RC_PORT/api/info"
	wait_for "http://localhost:$XMPP_STACK_DDP_PORT/health"
	wait_for "http://localhost:$XMPP_STACK_SERVICE_PORT/health"
	wait_for "http://localhost:$XMPP_STACK_OPENFIRE_ADMIN_PORT/login.jsp"

	# The license loads a few seconds after the HTTP server answers
	sleep 15
	if docker logs "$(container rocketchat)" 2>&1 | grep -q 'Url validation failed'; then
		log "The license does not accept $XMPP_STACK_ROOT_URL; set XMPP_STACK_ROOT_URL to the URL it names, then run down and up again"
		exit 1
	fi
	log "Stack is up. Run the PR's own suites first as a sanity check:"
	log "  $0 $WORKTREE $PR test tests/end-to-end/direct-messages.spec.ts tests/end-to-end/hosted-muc.spec.ts"
	;;

debug)
	printf 'services:\n  xmpp-server-service:\n    environment:\n      LOG_LEVEL: debug\n' >"$DEBUG_FILE"
	"${COMPOSE[@]}" -f "$DEBUG_FILE" up -d --no-build xmpp-server-service >/dev/null 2>&1
	wait_for "http://localhost:$XMPP_STACK_SERVICE_PORT/health"
	log "xmpp-server-service now logs at debug"
	;;

test)
	if [[ $# -eq 0 ]]; then
		log "Name the spec files to run, relative to $PKG"
		exit 1
	fi
	cd "$PKG"
	export NODE_EXTRA_CA_CERTS="$PKG/docker-compose/certs/generated/ca.pem"
	export XMPP_E2E_XMPP_DOMAIN=openfire.test
	export XMPP_E2E_XMPP_SERVICE="xmpp://localhost:$XMPP_STACK_OPENFIRE_C2S_PORT"
	export XMPP_E2E_SERVICE_URL="http://localhost:$XMPP_STACK_SERVICE_PORT"
	export TEST_API_URL="http://localhost:$XMPP_STACK_RC_PORT"
	export XMPP_E2E_RC_DDP_URL="http://localhost:$XMPP_STACK_DDP_PORT"
	node --import tsx --test --test-concurrency=1 --test-force-exit "$@"
	;;

down)
	ENTERPRISE_LICENSE="${ENTERPRISE_LICENSE:-unused}" "${COMPOSE[@]}" down -v --remove-orphans >/dev/null 2>&1 || true
	for image in "${PUBLIC_IMAGES[@]}"; do
		docker rmi -f "rc-xmpp-stack/$image:$TAG" "ghcr.io/rocketchat/$image:pr-$PR" >/dev/null 2>&1 || true
	done
	docker rmi "$SERVICE_IMAGE:$TAG" >/dev/null 2>&1 || true
	rm -f "$DEBUG_FILE"
	log "Stack down; pulled images removed, $SERVICE_IMAGE:local kept"
	;;

*)
	log "Unknown mode: $MODE (up, debug, test, down)"
	exit 1
	;;
esac

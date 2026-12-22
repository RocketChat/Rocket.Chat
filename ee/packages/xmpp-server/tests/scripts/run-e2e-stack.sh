#!/usr/bin/env bash
# Brings up Rocket.Chat and Openfire federating over XMPP, then runs the end-to-end suite against them.
set -euo pipefail

PACKAGE_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
REPO_ROOT="$(cd "$PACKAGE_ROOT/../../.." && pwd)"
COMPOSE=(docker compose -f "$PACKAGE_ROOT/docker-compose.test.yml")
DEV_COMPOSE_FILE="$PACKAGE_ROOT/docker-compose.dev.yml"
DIST_MOUNT=/app/ee/packages/xmpp-server/dist
CERTS_DIR="$PACKAGE_ROOT/docker-compose/certs/generated"
SERVICES=(account-service authorization-service presence-service ddp-streamer xmpp-server-service)
MAX_WAIT_SECONDS=300

export XMPP_STACK_RC_PORT="${XMPP_STACK_RC_PORT:-3000}"
export XMPP_STACK_SERVICE_PORT="${XMPP_STACK_SERVICE_PORT:-3039}"
export XMPP_STACK_DDP_PORT="${XMPP_STACK_DDP_PORT:-4000}"
export XMPP_STACK_OPENFIRE_C2S_PORT="${XMPP_STACK_OPENFIRE_C2S_PORT:-5222}"
export XMPP_STACK_OPENFIRE_ADMIN_PORT="${XMPP_STACK_OPENFIRE_ADMIN_PORT:-9090}"

IMAGE_TAG=""
SKIP_BUILD=false
RUN_TESTS=true
KEEP_RUNNING=false
DEV=false
RELOAD=false
REBUILD=()

usage() {
	cat <<EOF
Usage: $(basename "$0") [options] [-- <node --test arguments>]

Builds Rocket.Chat and these services from the working tree, starts them with Openfire, runs
the end-to-end suite, and tears everything down:

  ${SERVICES[*]}

  --image-tag TAG   use the images CI published to ghcr.io/rocketchat/rocket.chat/* under TAG
                    (for example pr-12345 or develop) instead of building
  --skip-build      reuse the images a previous run built
  --no-test         start the stack and leave it running without running the suite
  --keep-running    leave the stack running after the suite
  --dev             run xmpp-server-service on this package's local dist and leave the stack
                    running, so --reload can pick up changes to the package
  --reload          on a stack started with --dev: compile the package, restart
                    xmpp-server-service and run the suite, leaving the stack running
  --rebuild SERVICE on a running stack: build the image of SERVICE (rocketchat or one of the
                    services above) from the working tree, recreate its container and run
                    the suite; repeatable
  --down            tear down a stack left running and exit
  -h, --help        show this help

Arguments after -- replace the suite's default file list, e.g.
  $(basename "$0") -- --test-name-pattern='stores a message' tests/end-to-end/remote-muc.spec.ts

ENTERPRISE_LICENSE (a license with the xmpp-federation module) must be set in the environment or
in $PACKAGE_ROOT/.env. The license is checked against XMPP_STACK_ROOT_URL, http://rc.host by
default.
EOF
}

log() {
	echo "==> $*"
}

down() {
	# the license is only read when containers are created
	ENTERPRISE_LICENSE="${ENTERPRISE_LICENSE:-unused}" "${COMPOSE[@]}" down -v --remove-orphans
	rm -rf "$CERTS_DIR"
}

contains() {
	local needle=$1 item
	shift
	for item in "$@"; do
		[[ "$item" == "$needle" ]] && return 0
	done
	return 1
}

TEST_ARGS=()
while [[ $# -gt 0 ]]; do
	case "$1" in
		--image-tag)
			IMAGE_TAG="${2:?--image-tag needs a tag}"
			shift 2
			;;
		--skip-build)
			SKIP_BUILD=true
			shift
			;;
		--no-test)
			RUN_TESTS=false
			KEEP_RUNNING=true
			shift
			;;
		--keep-running)
			KEEP_RUNNING=true
			shift
			;;
		--dev)
			DEV=true
			KEEP_RUNNING=true
			shift
			;;
		--reload)
			RELOAD=true
			shift
			;;
		--rebuild)
			if ! contains "${2:-}" rocketchat "${SERVICES[@]}"; then
				echo "--rebuild takes one of rocketchat ${SERVICES[*]}" >&2
				exit 1
			fi
			REBUILD+=("$2")
			shift 2
			;;
		--down)
			down
			exit 0
			;;
		-h | --help)
			usage
			exit 0
			;;
		--)
			shift
			TEST_ARGS=("$@")
			break
			;;
		*)
			echo "Unknown option: $1" >&2
			usage >&2
			exit 1
			;;
	esac
done

ON_RUNNING_STACK=false
if [[ "$RELOAD" == true || ${#REBUILD[@]} -gt 0 ]]; then
	ON_RUNNING_STACK=true
fi

if [[ "$ON_RUNNING_STACK" == true && ( "$DEV" == true || "$SKIP_BUILD" == true || -n "$IMAGE_TAG" ) ]]; then
	echo "--reload and --rebuild work on a running stack and take no --dev, --skip-build or --image-tag" >&2
	exit 1
fi

if [[ -z "${ENTERPRISE_LICENSE:-}" ]] && ! grep -qs '^ENTERPRISE_LICENSE=.' "$PACKAGE_ROOT/.env"; then
	echo "ENTERPRISE_LICENSE is not set; export it or add it to $PACKAGE_ROOT/.env (see .env.example)" >&2
	exit 1
fi

# The bundle carries only the host's platform packages; the image runs on linux-musl
add_musl_platform_packages() {
	local node_modules=$1 arch dir name version target dest
	case "$(docker info --format '{{.Architecture}}')" in
		aarch64 | arm64) arch=arm64 ;;
		*) arch=x64 ;;
	esac

	while IFS= read -r dir; do
		name="$(node -p "require('$dir/package.json').name")"
		version="$(node -p "require('$dir/package.json').version")"
		case "$name" in
			@img/sharp-libvips-*) target="@img/sharp-libvips-linuxmusl-$arch" ;;
			@img/sharp-*) target="@img/sharp-linuxmusl-$arch" ;;
			@napi-rs/pinyin-*) target="@napi-rs/pinyin-linux-$arch-musl" ;;
			@esbuild/*) target="@esbuild/linux-$arch" ;;
			*) continue ;;
		esac
		dest="$(dirname "$dir")/${target#*/}"
		if [[ ! -d "$dest" ]]; then
			log "Adding $target@$version next to $name"
			mkdir -p "$dest"
			curl -fsSL "$(npm view "$target@$version" dist.tarball)" | tar xz -C "$dest" --strip-components=1
		fi
	done < <(find "$node_modules" -type d \( -path '*/@img/sharp-*' -o -path '*/@napi-rs/pinyin-*' -o -path '*/@esbuild/*' \) -prune)
}

# Builds the images of the given compose services: rocketchat and any of SERVICES
build_images() {
	local targets=("$@") build_dir turbo_version target filters=() services=() with_meteor=false
	build_dir="$(mktemp -d "${TMPDIR:-/tmp}/rc-xmpp-stack-XXXXXX")"
	export XMPP_STACK_BUILD_DIR="$build_dir" XMPP_STACK_REPO_ROOT="$REPO_ROOT"

	for target in "${targets[@]}"; do
		if [[ "$target" == rocketchat ]]; then
			with_meteor=true
			filters+=(--filter=@rocket.chat/meteor^...)
		else
			services+=("$target")
			filters+=("--filter=@rocket.chat/$target...")
		fi
	done
	log "Building workspace packages"
	(cd "$REPO_ROOT" && yarn turbo run build "${filters[@]}")

	if [[ "$with_meteor" == true ]]; then
		log "Building the web client"
		(cd "$REPO_ROOT/apps/meteor" && yarn build:client)
		log "Building the Meteor bundle"
		(cd "$REPO_ROOT/apps/meteor" && METEOR_FORCE_EXCLUDE_ARCHS=web.browser,web.browser.legacy METEOR_DISABLE_OPTIMISTIC_CACHING=1 meteor build --server-only --directory "$build_dir/rocketchat")
		add_musl_platform_packages "$build_dir/rocketchat/bundle/programs/server/npm/node_modules"
		# The bundle serves the web client from programs/client, assembled as build:ci does
		mkdir -p "$build_dir/rocketchat/bundle/programs/client"
		cp -RL "$REPO_ROOT/apps/meteor/_public/." "$build_dir/rocketchat/bundle/programs/client"
		cp -R "$REPO_ROOT/apps/meteor/vite/dist/bundle" "$build_dir/rocketchat/bundle/programs/client/"
	fi

	# Each service image builds from the pruned workspace closure, as CI does in .github/actions/build-docker
	turbo_version="$(node -p "require('$REPO_ROOT/package.json').devDependencies.turbo")"
	for service in ${services[@]+"${services[@]}"}; do
		log "Staging $service"
		(cd "$REPO_ROOT" && npx -y "turbo@$turbo_version" prune "@rocket.chat/$service" --skip-infer --use-gitignore=false --out-dir "$build_dir/$service" >/dev/null)
		find "$build_dir/$service" \( -name node_modules -o -name .turbo \) -type d -prune -exec rm -rf {} +
	done

	log "Building images"
	"${COMPOSE[@]}" build "${targets[@]}"
	rm -rf "$build_dir"
}

wait_for() {
	local service=$1 url=$2 elapsed=0
	log "Waiting for $service at $url"
	until curl -fsS -o /dev/null "$url" 2>/dev/null; do
		if [[ -n "$("${COMPOSE[@]}" ps --status exited --quiet "$service")" ]]; then
			echo "$service exited" >&2
			return 1
		fi
		if ((elapsed >= MAX_WAIT_SECONDS)); then
			echo "$service did not answer within ${MAX_WAIT_SECONDS}s" >&2
			return 1
		fi
		sleep 5
		elapsed=$((elapsed + 5))
	done
}

finish() {
	local status=$?
	if ((status != 0)); then
		"${COMPOSE[@]}" logs --tail 100 rocketchat ddp-streamer xmpp-server-service openfire || true
	fi
	if [[ "$KEEP_RUNNING" == true ]]; then
		log "Stack left running:"
		log "  Rocket.Chat          http://localhost:$XMPP_STACK_RC_PORT (rocketchat.internal.admin.test / rocketchat.internal.admin.test), XMPP domain rc.test"
		log "  DDP streamer         http://localhost:$XMPP_STACK_DDP_PORT"
		log "  xmpp-server-service  http://localhost:$XMPP_STACK_SERVICE_PORT/stats"
		log "  Openfire             xmpp://localhost:$XMPP_STACK_OPENFIRE_C2S_PORT, domain openfire.test; admin console http://localhost:$XMPP_STACK_OPENFIRE_ADMIN_PORT (admin / admin)"
		log "  CA certificate       $CERTS_DIR/ca.pem"
		if [[ "$DEV" == true ]]; then
			log "Pick up changes to the package with: $0 --reload"
		fi
		log "Tear down with: $0 --down"
	else
		down
	fi
	exit "$status"
}

compile_package() {
	log "Compiling @rocket.chat/xmpp-server"
	(cd "$PACKAGE_ROOT" && yarn build)
}

stack_mounts_dist() {
	local container
	container="$("${COMPOSE[@]}" ps --all --quiet xmpp-server-service)"
	[[ -n "$container" ]] && docker inspect --format '{{range .Mounts}}{{println .Destination}}{{end}}' "$container" | grep -qx "$DIST_MOUNT"
}

wait_for_service() {
	case "$1" in
		rocketchat) wait_for rocketchat "http://localhost:$XMPP_STACK_RC_PORT/api/info" ;;
		ddp-streamer) wait_for ddp-streamer "http://localhost:$XMPP_STACK_DDP_PORT/health" ;;
		xmpp-server-service) wait_for xmpp-server-service "http://localhost:$XMPP_STACK_SERVICE_PORT/health" ;;
	esac
}

if [[ "$ON_RUNNING_STACK" == true ]]; then
	if [[ -z "$("${COMPOSE[@]}" ps --status running --quiet rocketchat)" ]]; then
		echo "No stack is running; start one with: $0 --dev" >&2
		exit 1
	fi
	if stack_mounts_dist; then
		DEV=true
		COMPOSE+=(-f "$DEV_COMPOSE_FILE")
	elif [[ "$RELOAD" == true ]]; then
		echo "The running stack was not started with --dev; start one with: $0 --dev" >&2
		exit 1
	fi
	KEEP_RUNNING=true
	trap finish EXIT

	replaced=(${REBUILD[@]+"${REBUILD[@]}"})
	if [[ ${#REBUILD[@]} -gt 0 ]]; then
		build_images "${REBUILD[@]}"
	fi
	if [[ "$RELOAD" == true ]]; then
		compile_package
	fi
	if [[ ${#REBUILD[@]} -gt 0 ]]; then
		log "Recreating ${REBUILD[*]}"
		"${COMPOSE[@]}" up -d --wait --no-build --no-deps --force-recreate "${REBUILD[@]}"
	fi
	# A --dev stack runs the package's dist, which the image build also rewrites
	if [[ "$DEV" == true ]] && ! contains xmpp-server-service ${REBUILD[@]+"${REBUILD[@]}"}; then
		log "Restarting xmpp-server-service"
		"${COMPOSE[@]}" restart xmpp-server-service
		replaced+=(xmpp-server-service)
	fi
	for service in "${replaced[@]}"; do
		wait_for_service "$service"
	done
else
	log "Removing any previous stack"
	down

	if [[ -n "$IMAGE_TAG" ]]; then
		export XMPP_STACK_REGISTRY=ghcr.io/rocketchat/rocket.chat XMPP_STACK_TAG="$IMAGE_TAG"
		log "Pulling images tagged $IMAGE_TAG"
		"${COMPOSE[@]}" pull rocketchat "${SERVICES[@]}"
	elif [[ "$SKIP_BUILD" == false ]]; then
		build_images rocketchat "${SERVICES[@]}"
	fi

	if [[ "$DEV" == true ]]; then
		COMPOSE+=(-f "$DEV_COMPOSE_FILE")
		compile_package
	fi

	trap finish EXIT
	log "Starting the stack"
	"${COMPOSE[@]}" up -d --no-build

	wait_for rocketchat "http://localhost:$XMPP_STACK_RC_PORT/api/info"
	wait_for ddp-streamer "http://localhost:$XMPP_STACK_DDP_PORT/health"
	wait_for xmpp-server-service "http://localhost:$XMPP_STACK_SERVICE_PORT/health"
	wait_for openfire "http://localhost:$XMPP_STACK_OPENFIRE_ADMIN_PORT/login.jsp"
fi

if [[ "$RUN_TESTS" == true ]]; then
	log "Running the end-to-end suite"
	cd "$PACKAGE_ROOT"
	export NODE_EXTRA_CA_CERTS="$CERTS_DIR/ca.pem"
	export XMPP_E2E_XMPP_DOMAIN=openfire.test
	export XMPP_E2E_XMPP_SERVICE="xmpp://localhost:$XMPP_STACK_OPENFIRE_C2S_PORT"
	export XMPP_E2E_SERVICE_URL="http://localhost:$XMPP_STACK_SERVICE_PORT"
	export TEST_API_URL="http://localhost:$XMPP_STACK_RC_PORT"
	export XMPP_E2E_RC_DDP_URL="http://localhost:$XMPP_STACK_DDP_PORT"
	if [[ ${#TEST_ARGS[@]} -gt 0 ]]; then
		node --import tsx --test --test-concurrency=1 --test-force-exit "${TEST_ARGS[@]}"
	else
		yarn test:e2e
	fi
fi

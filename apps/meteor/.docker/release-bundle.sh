#!/usr/bin/env bash
# Packs the release tarball from the context stage-context.sh staged, in the layout of the Meteor bundle it replaces:
# `npm install` in `bundle/programs/server` installs the production dependencies for the machine it runs on, as the
# Docker image's builder stage does, and `node bundle/main.js` then starts the server.
set -euo pipefail

context="$(cd "$1" && pwd)"
out="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

cp -R "$context" "$work/bundle"
# Ships what the Docker image keeps of the app: its build, its package.json for the install, and the install's scripts, moved below.
find "$work/bundle/apps/meteor" -mindepth 1 -maxdepth 1 ! -name dist ! -name package.json ! -name .docker -exec rm -rf {} +
find "$work/bundle/apps/meteor/dist/_public" -name '*.map' -type f -delete

printf "import('./apps/meteor/dist/server/start.js');\n" >"$work/bundle/main.js"
mkdir -p "$work/bundle/programs/server"
# Outside the app, where trim.sh does not delete them, so `npm install` can run again, such as after a Node.js upgrade.
# Without yarn's install state, each install also builds the native modules again, for the Node.js version it runs on.
mv "$work/bundle/apps/meteor/.docker/prune-node-modules.mjs" "$work/bundle/apps/meteor/.docker/trim.sh" "$work/bundle/programs/server/"
rm -rf "$work/bundle/apps/meteor/.docker"
cat >"$work/bundle/programs/server/package.json" <<'EOF'
{
	"name": "rocket.chat-bundle",
	"private": true,
	"scripts": {
		"install": "cd ../../apps/meteor && rm -f ../../.yarn/install-state.gz && NODE_ENV=production node ../../.yarn/releases/yarn-*.cjs workspaces focus rocket.chat @rocket.chat/meteor --production && node ../../programs/server/prune-node-modules.mjs . && sh ../../programs/server/trim.sh ../.."
	}
}
EOF

tar czf "$out" -C "$work" bundle

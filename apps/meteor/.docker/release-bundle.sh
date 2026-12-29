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

printf "import('./apps/meteor/dist/server/start.js');\n" >"$work/bundle/main.js"
mkdir -p "$work/bundle/programs/server"
cat >"$work/bundle/programs/server/package.json" <<'EOF'
{
	"name": "rocket.chat-bundle",
	"private": true,
	"scripts": {
		"install": "cd ../../apps/meteor && NODE_ENV=production node ../../.yarn/releases/yarn-*.cjs workspaces focus rocket.chat @rocket.chat/meteor --production && node .docker/prune-node-modules.mjs . && sh .docker/trim.sh ../.."
	}
}
EOF

tar czf "$out" -C "$work" bundle

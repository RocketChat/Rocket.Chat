#!/usr/bin/env bash
# Packs the release tarball from the context stage-context.sh staged, in the layout of the Meteor bundle it replaces:
# `node bundle/main.js` starts the server, and `npm install` in `bundle/programs/server` stays a valid install step.
# The native modules are built for the platform this runs on.
set -euo pipefail

context="$(cd "$1" && pwd)"
out="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

cp -R "$context" "$work/bundle"
(cd "$work/bundle/apps/meteor" && NODE_ENV=production node ../../.yarn/releases/yarn-*.cjs workspaces focus rocket.chat @rocket.chat/meteor --production)
node "$work/bundle/apps/meteor/.docker/prune-node-modules.mjs" "$work/bundle/apps/meteor"
sh "$work/bundle/apps/meteor/.docker/trim.sh" "$work/bundle"

printf "import('./apps/meteor/dist/server/start.js');\n" >"$work/bundle/main.js"
mkdir -p "$work/bundle/programs/server"
printf '{\n\t"name": "rocket.chat-bundle",\n\t"private": true\n}\n' >"$work/bundle/programs/server/package.json"

tar czf "$out" -C "$work" bundle

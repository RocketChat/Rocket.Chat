#!/bin/sh
# Trims a production install of the workspace (`yarn workspaces focus rocket.chat @rocket.chat/meteor --production`) in
# the given directory to what the server runs: the app's `dist`, the production dependencies, and the `dist` of the
# workspace packages the install linked.
set -eu
root="$(cd "$1" && pwd -P)"
cd "$root"
# The install creates this directory only when a dependency of the app can't be hoisted to the root
mkdir -p apps/meteor/node_modules

keep="$(find node_modules/@rocket.chat apps/meteor/node_modules/@rocket.chat -maxdepth 1 -type l -exec readlink -f {} \; 2>/dev/null | sed "s#^$root/##")"
[ -n "$keep" ] || { echo 'trim: no linked workspace packages found, aborting' >&2; exit 1; }
for d in packages/* ee/packages/*; do
	if printf '%s\n' "$keep" | grep -qxF "$d"; then
		[ -d "$d/dist" ] && rm -rf "$d/src" || true
	else
		# the manifest stays: installing again needs every workspace the lockfile lists
		find "$d" -mindepth 1 -maxdepth 1 ! -name package.json -exec rm -rf {} +
	fi
done
find apps/meteor -mindepth 1 -maxdepth 1 ! -name dist ! -name node_modules ! -name package.json -exec rm -rf {} +
rm -rf .yarn/cache node_modules/typescript node_modules/@typescript node_modules/@rocket.chat/fuselage/test
find node_modules apps/meteor/node_modules packages ee/packages \( -name '*.map' -o -name '*.d.ts' -o -name '*.d.mts' -o -name '*.d.cts' \) -type f -delete
# The install builds native modules from source where they have no prebuilt binary; only the binaries are needed.
find node_modules apps/meteor/node_modules packages ee/packages -path '*/build/Release/obj.target' -type d -prune -exec rm -rf {} +

#!/usr/bin/env bash
# Stages the Docker build context of the Rocket.Chat image in the given directory, after build:ci built the app: the
# workspace closure of the app as `turbo prune` lays it out, with its build output and without node_modules.
set -euo pipefail

out=$1
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$root"

turbo_version="$(node -p "require('./package.json').devDependencies.turbo")"
rm -rf "$out"
npx -y "turbo@$turbo_version" prune @rocket.chat/meteor --skip-infer --use-gitignore=false --out-dir "$out" >/dev/null
find "$out" \( -name node_modules -o -name .turbo \) -type d -prune -exec rm -rf {} +

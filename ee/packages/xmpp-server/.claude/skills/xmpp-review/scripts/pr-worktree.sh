#!/usr/bin/env bash
# Adds a detached worktree at a pull request's head commit, with this checkout's dependencies
# linked, so the PR's code can be compiled and tested without touching the checkout.
#
#   pr-worktree.sh <pr number> <destination>
#
# Prints the head commit. Workspace packages resolve through the linked node_modules to this
# checkout's copies, so code that imports another workspace package the PR changed sees the
# checkout's version: compile the package under review from the worktree's own sources.
# Remove with: git worktree remove --force <destination>
set -euo pipefail

if [[ $# -ne 2 ]]; then
	echo "usage: $(basename "$0") <pr number> <destination>" >&2
	exit 1
fi
PR=$1
DEST=$2
REPO=RocketChat/Rocket.Chat
ROOT="$(git rev-parse --show-toplevel)"

SHA="$(gh pr view "$PR" -R "$REPO" --json headRefOid --jq .headRefOid)"
git -C "$ROOT" fetch --quiet origin "refs/pull/$PR/head"
if [[ "$(git -C "$ROOT" rev-parse FETCH_HEAD)" != "$SHA" ]]; then
	git -C "$ROOT" fetch --quiet origin "$SHA"
fi
git -C "$ROOT" worktree add --quiet --detach "$DEST" "$SHA"

for dir in "" apps/meteor ee/packages/xmpp-server; do
	source_dir="$ROOT${dir:+/$dir}/node_modules"
	target_dir="$DEST${dir:+/$dir}/node_modules"
	if [[ -d "$source_dir" && ! -e "$target_dir" ]]; then
		ln -s "$source_dir" "$target_dir"
	fi
done

echo "$SHA"

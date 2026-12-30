# Reproducing a finding against Openfire

The stack in `docker-compose.test.yml` runs Rocket.Chat in microservices mode and Openfire
5.1 federating with it. `docs/operations.md` ("The Openfire stack") documents
`yarn test:e2e:stack`. This file covers running it for *someone else's* PR, from a scratch
worktree, and the traps that break a run.

## Choosing how to get the PR's code into the stack

| Way | Cost | When |
| --- | --- | --- |
| `yarn test:e2e:stack` in the worktree | Full yarn install and image build from the PR: slow, gigabytes | An exact reproduction, or the PR changes the service's dependencies |
| `scripts/stack-from-pr.sh` | Pulls CI images, compiles this package only | Default for a review |

`stack-from-pr.sh` does what a review needs:

- **Rocket.Chat and the account, authorization, presence and DDP services** come from CI.
  The PR's build publishes them as `ghcr.io/rocketchat/<service>:pr-<n>`, built from
  `refs/pull/<n>/merge` (the PR merged into `develop` when CI ran).
- **`xmpp-server-service`** is private on ghcr. The script reuses a local
  `rc-xmpp-stack/xmpp-server-service:local` image (from an earlier `yarn test:e2e:stack`
  on this machine) and mounts the PR head's freshly compiled `dist` over the package, via
  `docker-compose.dev.yml`. Without a local image, run one `yarn test:e2e:stack --no-test`
  first, or ask the user to `docker login ghcr.io` themselves; never log in for them.

`yarn test:e2e:stack --image-tag pr-<n>` looks for images under
`ghcr.io/rocketchat/rocket.chat/*`, but CI publishes to `ghcr.io/rocketchat/*`, so it finds
nothing. That's why the script pulls and retags them itself.

## What a mixed stack proves

The package code under review ran from the PR head; the service's dependencies
(`@rocket.chat/models`, `core-typings`, the service entrypoint) came from the older local
image. Before reporting, compare the model methods and type guards the finding goes
through, inside the image, against the PR head:

```bash
docker run --rm --entrypoint sh rc-xmpp-stack/xmpp-server-service:local -c \
  'grep -n -A12 "^    upsertXMPPUser(" /app/packages/models/dist/models/Users.js'
```

```bash
git log --oneline --since=<image date> <head sha> -- packages/models/src/models/Users.ts
```

If they match, say "reproduced on the Openfire e2e stack running this PR's code" and keep
the build details ready in case someone asks. If they differ, rebuild the service image from
the worktree (`--rebuild xmpp-server-service`) before claiming anything.

## Before the first run

- **License URL.** The license names the URL it's valid for. Set `XMPP_STACK_ROOT_URL` to
  it (for a license issued for `localhost:3000`: `http://localhost:3000`). A mismatch logs
  `License … Url validation failed`, XMPP stays off, and every test fails with
  `remote-server-not-found` from the reachability check.
- **`ENTERPRISE_LICENSE`** must be in the environment or the package's `.env`. Never print
  it.
- **Ports** 3000, 3039, 4000, 5222 and 9090 must be free.
- **Sanity check.** Run the PR's own `direct-messages.spec.ts` and `hosted-muc.spec.ts`
  first. If they fail, the setup is wrong and nothing else means anything yet.

## Writing the check

Start from `assets/verify-spec.ts.template`, copied to the worktree as
`tests/end-to-end/verify-review.spec.ts` (its imports are relative to that folder).

- **Usernames holding `@` log in as an email.** Give such a user an email equal to the
  username, lowercased.
- **Give every such user a display name without `@`.** The display name defaults to the
  username, and the device-management login email (`` `${name} <${email}>` ``) is then an
  invalid address. The unhandled rejection takes the Rocket.Chat container down (exit 1),
  and every later test fails with `ECONNREFUSED`.
- **`createLocalUser` computes the user's JID**, so it throws `InvalidJidError` for a
  username over 1023 bytes escaped. Create such users with `createUser` from
  `apps/meteor/tests/data/users.helper` instead.
- **Wait on the service, not on time.** Read `handledCount(event)` before the trigger, then
  `waitUntilHandledCount(event, before + 1)`. `/stats` also shows `failed` per event, which
  is often the evidence.
- **Look in the database** for what was stored, through `execFileSync('docker', ['exec',
  'xmpp-server-mongo-1', 'mongosh', …])`. A shell would expand `$regex` and `$in`.
- **See the address a stanza arrived with**: the service logs it at debug. Layer a
  compose file setting `LOG_LEVEL: debug` on `xmpp-server-service` and recreate that one
  service (`stack-from-pr.sh --debug` does this).
- **Restart the service** from the test with `docker restart <container>`, then poll
  `/stats` until it answers and give the restore a few seconds.

## Reading the results

- A case that fails its assertion confirms the finding; read its `OBSERVED` lines for the
  details the comment will quote.
- A case that errors (`socket hang up`, `ECONNREFUSED`, `login failed`) is a setup
  problem: check `docker ps -a` and the Rocket.Chat logs before anything else.
- Add a control (same steps, no trigger) whenever the setup could explain the result.

## Tearing down

```bash
scripts/stack-from-pr.sh <worktree> <n> --down
```

The script brings the stack down with its volumes, removes the images it pulled and
retagged, and leaves the local `:local` images alone. Remove the worktree afterwards.

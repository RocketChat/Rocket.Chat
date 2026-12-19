---
name: xmpp-review
description: >
  Review a pull request that changes XMPP federation in Rocket.Chat: the
  ee/packages/xmpp-server package, the Meteor hooks in apps/meteor/ee/server/hooks/xmpp,
  or the federation helpers in apps/meteor/server/services/federation. Finds the bugs, checks
  each one against the XEPs, RFCs and the Openfire implementation, reproduces it on the
  Openfire e2e stack when it depends on another server, and drafts the review as markdown
  with permalinks. Use whenever someone asks to review, QA, check or comment on a PR or
  branch that touches JIDs, escaping, MUC rooms, S2S, XMPP users or the XMPP hooks, even if
  they only paste a PR link. Not for draft specs: those go to /xmpp-spec.
arguments: [target]
---

`scripts/`, `references/` and `assets/` are in this skill's own folder,
`.claude/skills/xmpp-review/`. Every other path is relative to `ee/packages/xmpp-server/`,
wherever the session started. Run the scripts from inside the checkout. `$target` is a pull
request number or URL, or a branch.

A review here is worth only as much as its evidence. XMPP bugs hide in the space between
our code, the standards and the other server: a change can pass every test we have and
still drop every message an Openfire user sends. So every finding ends up labelled with
how it was verified, and the ones that depend on another server get run against one.

## 1. Gather the change without touching the checkout

The user's checkout is theirs: never switch its branch or stash its work.

- Diff: `gh pr diff <n> -R RocketChat/Rocket.Chat`, run on its own.
- Head commit: `gh pr view <n> -R RocketChat/Rocket.Chat --json headRefOid`. Pin every
  link and every run to it.
- Code to run: `scripts/pr-worktree.sh <n> <scratch dir>` fetches the head commit and
  adds a detached worktree with the dependencies linked. Remove it when done
  (`git worktree remove --force <dir>`).
- Files the diff does not touch can be read from the checkout, but only after checking
  that the checkout has the diff's lines; otherwise read them at the head commit with
  `gh api "repos/RocketChat/Rocket.Chat/contents/<path>?ref=<sha>" -H 'Accept: application/vnd.github.raw'`.

## 2. Read what the change is held to

Before judging code, read what decides whether a behaviour is a bug:

- `CLAUDE.md` of this package and of the repo root: their rules are reviewable.
- The specs the diff edits or its code belongs to (`docs/specs/*.md`): every `R`, the
  Out of scope list and Known defects. A behaviour the spec asks for is not a bug, however
  odd it looks; say so as a question about the spec instead.
- The ADRs the spec lists, and `docs/compliance.md`.

## 3. Find candidates

Go through the diff hunk by hunk, then the functions around each hunk, then the callers of
what changed. Use `references/checklist.md`: it lists the questions that found real bugs in
this package, grouped by area (addressing, identity, MUC, error containment, Meteor hooks,
conventions). Keep every candidate with a concrete failure scenario; judging comes next.

## 4. Check each candidate against the standards and Openfire

For each candidate, decide what the standards say and what a real peer does:

- `references/standards.md` has the rules that matter most here (RFC 7622 localparts,
  XEP-0106 escaping, XEP-0045 entry and reflection) with anchors checked to resolve to the
  cited section. Fetch the section itself before quoting anything not listed there.
- `references/openfire.md` says what Openfire does with addresses, usernames and stanzas,
  and how to cite its source at a pinned commit.

A candidate can come out of this step three ways: confirmed as a standards or interop
problem, reframed (for example: refusing the JID is correct, but the failure spreads too
far), or withdrawn because the spec or the standard asks for exactly that behaviour.
Withdrawing is a result worth reporting, not a failure.

## 5. Verify, from the cheapest proof up

Use the cheapest proof that settles each claim, and record which one you used:

1. **Read**: the code path, at the head commit.
2. **Ran in isolation**: a scratch unit test in the worktree (`node --test` with
   `--experimental-test-module-mocks` for `apps/meteor/**/*.test.ts`, jest for this
   package), a `tsx -e` snippet, or a throwaway `mongod` for index and upsert behaviour
   (`mongod --dbpath <scratch> --port 27999`, run in the background, never `--fork` on
   macOS).
3. **Ran against Openfire**: the e2e stack, for anything that depends on what the other
   server sends. Follow `references/e2e-stack.md`; it lists every trap that cost a run.
   Copy `assets/verify-spec.ts.template` to the worktree's
   `tests/end-to-end/verify-review.spec.ts` (it is not a `.ts` file here, so the package
   lint skips it): each case asserts the behaviour the standard asks
   for, logs `OBSERVED` lines, and a failure is the confirmation.

Add a control whenever the cause could be the setup: the same steps without the trigger
should pass. When a run shows a different outcome from the one predicted, report what
happened, not what was predicted.

## 6. Classify

- **important**: a bug this PR adds or makes worse.
- **pre-existing**: real, but the PR did not introduce it. Still worth a comment when the
  PR claims to fix the area (for example marks a standard `implemented`).
- **nit**: performance, wording, a convention.
- **question**: behaviour the spec asks for that may not be intended.

## 7. Draft the review

Write the review as markdown for the user to paste; posting it is their call, never this
skill's. Use this shape:

````
## Review summary
<what is right, what blocks merge, what is older than the PR, how it was verified>

---

### [`<file>` L<n>](https://github.com/RocketChat/Rocket.Chat/blob/<head sha>/<path>#L<n>)
<the problem as a user of the code sees it, with links to the lines and the standard>
<how it was reproduced, briefly>
<the change to make, as a question when it is a design call>

### General comment (not tied to a diff line)
<findings in files the diff does not touch>
````

- Link to code at the head commit (`blob/<sha>/<path>#L<a>-L<b>`; add `?plain=1` for a
  markdown file so line anchors work), to standards by section anchor, and to Openfire and
  Tinder at a pinned commit.
- Say "reproduced on the Openfire e2e stack" only for what the stack ran, and be ready to
  say how the stack was built (see `references/e2e-stack.md`, "What a mixed stack proves").
- Keep each comment to the problem, the evidence and the ask. No praise padding.

Finish in the conversation with a short table: each finding, its class, and how it was
verified (read / ran in isolation / ran against Openfire / withdrawn). Then name what was
not verified.

## Cleaning up

Leave nothing running: `docker compose … down -v`, remove pulled and retagged images that
were not on the machine before, remove the worktree, stop any throwaway `mongod`. Copy any
scratch specs worth keeping to the scratchpad first; a confirmed finding's spec is a good
start for the PR's `it.skip` test.

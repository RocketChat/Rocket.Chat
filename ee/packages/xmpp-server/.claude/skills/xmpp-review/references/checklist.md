# Review checklist

Questions that found real bugs in this package. Ask the ones that match what the diff
touches; each names the place to look and why it matters.

## Addressing

- **Is a localpart case-folded before it is compared or looked up?** RFC 7622 §3.3 makes a
  localpart case-insensitive, and Openfire lowercases the `to` of every stanza its clients
  send. A lookup with `Users.findOneByUsername` (exact match) after `localUsernameOf` misses
  any username with a capital. Look at every inbound handler that turns a JID into a user.
- **Is a remote user's JID stored in one spelling?** `normalizeUserBareJid` lowercases the
  domain only; `normalizeRoomJid` lowercases the localpart too. A JID typed with capitals
  creates a record that the peer's own (lowercase) traffic never matches, and the unique
  username index is case-sensitive, so a second record is created beside it.
- **Escaping:** is a local username escaped (`escapeLocalpart`) wherever it becomes a JID,
  and unescaped only after case-folding (XEP-0106 §4.1.2)? Does a round trip return the
  username?
- **Length:** `escapeLocalpart` throws `InvalidJidError` above 1023 bytes. Rocket.Chat
  puts no maximum on username length, so the throw is reachable with default settings.
  Where does it surface? A throw inside a loop (startup restore, room registration) stops
  every later item.
- **Domains:** normalized (IDNA, lowercase, one trailing dot removed) before every
  comparison and before they become part of a username?
- **Bare vs full:** is the resource stripped before a JID becomes a username?

## Identity

- **Local or remote is decided by the record** (`isUserXMPPFederated`, `isUserFederated`),
  never by the shape of the username. SAML and LDAP can give a local user a username like
  `alice@corp.example`.
- **Two users can hold names that differ only in case**: the unique `username` index
  (Meteor accounts) is case-sensitive, while `username_insensitive` is not unique. Which one
  wins when a name is resolved without case? Does the spec say?
- **Can a remote server make us store or act on a record that is not its own?** Inbound
  handlers that look up by username must reject records of the wrong kind (a local user
  where an XMPP one is expected, a remote one where a local one is).
- **Upserts:** `Users.upsertXMPPUser` matches XMPP records only; a username a local user
  holds fails on the unique index (E11000). What does the caller do with that failure?

## Rooms (XEP-0045)

- **Who is admitted where?** Open rooms admit anyone not banned (§4.2); members-only
  rooms refuse non-members with `registration-required` (§7.2.6).
- **Does everyone see the same messages?** The MUC core admits an occupant and reflects its
  messages to the other XMPP occupants before the service's handler runs. If the handler
  then fails (for example the user upsert), Rocket.Chat members never see what XMPP
  occupants see, which breaks §7.4.
- **Restarts:** core state is rebuilt from the database (ADR 0012). Does one bad room or
  member stop the rest of `restoreMucState`?
- **Leaving and kicks:** can a remote occupant's leave remove a local member who shares a
  name?

## Error containment

- Every event handler runs under `track`; a throw there is counted in `/stats` `failed`.
  Is a per-item failure contained to that item?
- Outbound paths (`sendMessage`, presence, invites) should skip a user who cannot be
  addressed instead of failing the whole send.

## Meteor hooks and helpers

- Hooks such as `beforeAddUsersToRoom` run for every room. Does new work there stay cheap
  when XMPP is off or the room is not federated?
- A case-insensitive regex (`^…$`, `i` flag) cannot use an index; the `en`/strength-2
  collation matches `username_insensitive`. Measure on a throwaway `mongod` before claiming
  a cost.
- Database access goes through named model methods (`docs/database-access.md`).

## Conventions (package `CLAUDE.md`)

- A behaviour change edits the spec in the same PR, and `docs/compliance.md` with it.
- A known bug is a `D<n>` entry plus an `it.skip` test linking the anchor; a fix un-skips
  the test and deletes the entry. Marking a standard `implemented` while a gap remains
  (or is declared out of scope) deserves a comment.
- Tests name the requirement they prove (`R3`) or the defect they pin (`D1`).
- `src/` outside `src/service/` imports nothing from `@rocket.chat/*` except `emitter`.
- Comments state intent, not mechanism (`docs/code-comments.md`).

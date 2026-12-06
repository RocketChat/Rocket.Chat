# Security labels

## What the feature does

A security label says how sensitive one message is: a classification such as NATO SECRET, plus
categories such as a special handling caveat or the nations it may be released to. Rocket.Chat
attaches a label to every message in a labelled room, shows it to readers, and only delivers the
message to people whose clearance covers it. A reader who is not cleared never receives the
message: it is missing from history, search, counts, notifications and the live stream, with
nothing to say it was there.

Labels follow ADatP-4774 (what a label is). Over XMPP federation they travel in XEP-0258
`<securitylabel/>` elements carrying an ADatP-4774 label bound per ADatP-4778.2 chapter 4, as FMN
Spiral 6 requires.

The rules that decide who may read what come from one **SPIF** (Security Policy Information File,
Open XML SPIF) that an administrator uploads. The SPIF defines the classifications, their order,
the categories, how each kind of category is evaluated, and how labels are written on screen.

## Decisions

These hold for every part of the feature. Change one only with a new entry here.

1. **One decision point: the ABAC local PDP.** Every "may this person read this label?" question
   is answered by `LocalPDP` in `@rocket.chat/abac`, which uses the pure engine in
   `@rocket.chat/security-labels`. Nothing else calls the engine's access functions directly.
2. **The Virtru PDP is not changed.** Security labels are unavailable while `ABAC_PDP_Type` is
   `virtru`. New `IPolicyDecisionPoint` methods are optional, and only `LocalPDP` implements them.
3. **Clearances are ABAC attributes.** Activating a SPIF turns its classifications and category
   tags into ABAC attribute definitions, each with a rule type:

   | SPIF element | Attribute rule | Meaning for a person or a server |
   |---|---|---|
   | classifications | `ordered` | holds this value or a higher one |
   | restrictive tag | `allOf` | holds every value the label carries |
   | permissive tag | `anyOf` | holds at least one value the label carries |
   | informative tag (tagType7) | `informative` | shown, never evaluated |

   A user's clearance is their `abacAttributes` (synced from LDAP as today). There are no separate
   clearance fields on users or rooms.
4. **A room's clearance is its ABAC room attributes.** There is no separate ceiling control. A room
   with no classification attribute has no room-level limit; each reader is still checked.
5. **Enforcement has three checks**, the same model Isode uses:
   - **Peer (entry and exit over federation):** a labelled stanza from another server is checked
     against that server's clearance; a message is sent to another server only if that server's
     clearance covers it. Remote occupants of a room are admitted by their server's clearance;
     their server checks each of its own users.
   - **Room:** every message, local or remote, must be within the room's clearance.
   - **Reader:** each local reader's own clearance is checked before anything about the message
     reaches them.
6. **Fail closed.** No clearance under the active policy means deny. A policy that is not loaded,
   or an engine error, refuses sends, joins and invites and omits messages from reads, but never
   removes members during re-evaluation.
7. **Labels are permanent.** A label cannot change after the message is sent; an edit keeps its
   label; an XMPP correction with a different label is refused. Text edits on labelled messages are
   a setting.
8. **Quotes never reveal more.** A message quoting labelled messages gets the most restrictive
   combination of their labels: highest classification, union of restrictive categories,
   intersection of permissive ones.
9. **Unlabelled inbound XMPP messages** are refused when *Label required on every message* is on;
   otherwise they take the room's default label.
10. **No NATO SPIF in this repository.** Tests use the synthetic NORTH SHIELD and EXERCISE policies.

## Sending a message

Every new message is labelled in `sendMessage` (`apps/meteor/server/lib/messages/securityLabelFields.ts`),
right after `MessageService.beforeSave`, which resolves the message's quotes; `beforeSave` also runs for
pins and edits of stored messages, so it is not where a label is decided. The label is, in order: the
one the sender chose, the room's default, then the workspace default (*Default room label*: lowest or highest classification the
sender may use there). Without one, the message is refused while *Label required* is on and sent
unlabelled otherwise. A label in a room without labels is refused. The server then sets
`securityLabel`, `securityLabelMeta` (policy version, source, who and when) and `securityAccess`
(what a reader must hold), replacing any of them a client or an app sent. A message type does not
exempt a message, since clients may set one.

### Quotes and forwards

A message that quotes or forwards labelled messages (a forward is a quote posted in another room) carries
a label covering all of them, computed by `combineLabels` in the engine: the highest classification, every
restrictive and informative category, and for each permissive tag only the values every quoted label
using it allows, so a quote is never releasable to more parties than its sources. The composer shows that
label locked; a label the sender sends anyway must dominate it. The message is refused
(`error-security-label-quote-not-allowed`) when no label can cover the quotes (permissive values with
nothing in common, another policy) or when its room has labels off, and, as any label, when the sender or
the room is not cleared for it. Unlabelled quoted messages add nothing. The quoted messages are the ones
`beforeSave` turned into quote attachments, so links the sender may not open count for nothing.

### Edits, pins and discussions

An edit keeps the label the message was sent with, whatever the client sends. It is refused when the
workspace keeps labelled messages as sent (*Allow text edits* off), when the editor is not cleared for
the label, and when the new text quotes a message the label does not cover. The check runs before the
edit-history copy is written. A pin notice and a discussion's notices carry the label of the message they
show. On CE, labelled messages are not edited and nothing quotes them.

Writers that create messages without `sendMessage` (imports, server system messages, the
discussion notice, edit-history copies) are listed with their reason in
`securityLabelInventory.test.ts`, which fails when a new one appears.

## Reading labels

Each message shows its label as a tag at the start of its first line: a dot in the classification's
colour and the portion marking, or the full marking when the workspace sets *Label display* to full.
The portion marking is the classification's short phrase, then each category group set apart by ` • `
(`NS-S • PARTNERS • POLAR DAWN`), with the values of one group joined by `/`. A SPIF qualifier (prefix,
suffix, separator) applies only where its `markingCode` places it, so a `REL TO ` prefix given for page
markings stays out of the portion marking, and a SPIF separator given for portion markings replaces the dot.
A message without a label shows "No label" in a room with labels on. Markings are not stored on the
message: the client asks `POST /v1/abac/security-labels/describe` once per distinct label, in the
reader's language, so a message that arrives over the stream needs nothing more than its label. The same
answer carries the label's parts as the SPIF names them (policy and version, classification, categories
per tag), which the details dialog shows with who applied the label and when. Consecutive messages from
one sender stay grouped when their labels differ, since each carries its own tag.

## Who reads a labelled message

A message reaches a person only when one of their clearances meets the message's access requirement
(`securityAccess`), the requirement the label was turned into when the message was saved. Message
reads carry a *reader*: a user's clearances (`Abac.getReaderAccess`), `'system'` for the server's own
work, or `'unrestricted'` while the workspace has never activated a security policy, so such a
workspace runs the same queries as before. Once a policy has been activated (the hidden setting
`ABAC_Security_Labels_In_Use`), a reader without clearances, someone reading without signing in, and
every reader on CE see only unlabelled messages. A labelled message whose requirement is missing, or
was computed under another policy, is read by no one until it is recomputed.

The reader-aware model methods take the reader as their first argument and narrow their query with
`withReader` (`packages/models/src/models/messageReader.ts`); the few reads that build their own query
call `withReader` themselves, and `securityLabelInventory.test.ts` lists every such read with its reason.
`isReadableBy` applies the same rule to messages already loaded: `normalizeMessagesForUser` drops what
the reader may not read, so a path that misses the filter still returns nothing it should not, and
single-message lookups answer "not found". The cleared reader for each path:

| Path | Reader |
|---|---|
| Room and thread history, sync, search, mentions, starred, pinned, discussions, counters | the requesting user |
| `im.messages.others`, `audit.messages`, room and personal exports | the requesting administrator, auditor or user |
| Apps-Engine reads | the app's user |
| Omnichannel, Matrix federation | `'system'`: those rooms refuse labels |
| Smarsh compliance archive | `'system'` |

The live stream decides per subscriber (`packages/streamer/src/messageReaderGate.ts`): an unlabelled
message goes out with no lookup, and a labelled one only to subscribers whose clearances meet its
requirement, on the room stream and on the user's own-messages feed. Clearances are asked from the ABAC
service once per user and kept for ten seconds, and dropped when the security policy changes; when the
service gives no answer, the subscriber receives nothing labelled. The full message, label included,
still crosses the broker between services: the filter runs where the subscriber's socket is.

Nothing about who may read a message is stored on it besides its access requirement, so a change to
someone's clearances (an LDAP sync, an edit) takes effect at their next read; the live stream picks it
up within ten seconds. When a policy is replaced by a version of itself, the requirement of every
message labelled under it is recomputed once in the background (`recomputeSecurityAccess`): one instance
claims the work on the policy document, saves its place after each batch, and another resumes it if
that instance stops. A policy with another identifier recomputes nothing: messages labelled under the
old one stay readable by no one.

### Around a labelled message

Members a label does not clear get nothing from it besides the gap in the room
(`getUnclearedMemberIds`): no unread, mention, alert or thread-unread count, and no push, e-mail or
desktop notification. Cleared members are notified without the content ("Sent a labelled message"),
since notifications leave through services that hold no clearance. The room keeps a labelled last
message without its content (`roomLastMessage`), because every member receives the same room document,
and the sidebar shows "Labelled message" in its place.

| Side channel | Outcome |
|---|---|
| Reactions, stars, pins, follow, report, read receipts, thread read marks | refused as if the message did not exist, for a user it does not clear |
| Quotes and permalinks | the quoting message's label must dominate the quoted one (sending rules) |
| Discussions | rooms with labels cannot have discussions |
| Outgoing webhooks | not triggered by labelled messages |
| Typing indicators | accepted: they show activity, not content |
| Moderation console | open gap: a report keeps a copy of the message, shown to moderators whatever their clearance |
| Apps-Engine message events (`IPostMessageSent` and the like) | open gap: events reach every app, whatever its user's clearance |
| AI search index | open gap: the external index receives message text; results are filtered on the way back |
| Smarsh compliance archive | accepted for now as a server function; who may receive it is an open gap |

## Where the code lives

| Part | Location |
|---|---|
| SPIF parser, label validation, access, dominance, markings, catalog | `ee/packages/security-labels` |
| Label and clearance types | `packages/core-typings/src/ISecurityLabel.ts` |
| Decisions, attributes from the SPIF, policy storage | `ee/packages/abac` (`LocalPDP`, `SpifAttributeStore`) |
| Settings, REST, hooks | `apps/meteor/ee/server` (ABAC areas) |
| XMPP carriage | `ee/packages/xmpp-server`, documents in `docs/security-labels/` |

## Standards

- ADatP-4774 (STANAG 4774): confidentiality metadata label syntax.
- ADatP-4778 (STANAG 4778): metadata binding; ADatP-4778.2 chapter 4 for XMPP.
- XEP-0258: Security Labels in XMPP.
- Open XML SPIF 2.1 (`http://www.xmlspif.org/spif`).
- FMN Spiral 6 Service Instructions for Text-based Collaboration.

The ADatP-4778.2 text is not public. Until it is available, the XMPP label binding is built from
XEP-0258 and public examples, marked provisional, and nothing is declared conformant.

## Not covered

Matrix federation, omnichannel rooms, mobile clients (they follow one release after web),
translation between two different SPIFs, BER/ESS labels, and the JSON label syntax of
ADatP-4774.7 (the codec leaves room for it).

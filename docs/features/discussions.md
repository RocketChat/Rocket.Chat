# Discussions

A discussion is a room that belongs to another room: it has its own members and history, and points at its
parent through `prid`. A discussion started from a message also points at that message through `pmid`. This note
covers how one is created, where it shows up, why discussions never nest, and where a discussion started from a
message inside another discussion lives.

## Creating a discussion

Every client path ends in `createDiscussion` (`apps/meteor/server/meteor-methods/messages/createDiscussion.ts`):
the REST endpoint `rooms.createDiscussion` and the apps bridge both call it. It requires:

- the `Discussion_enabled` setting;
- `start-discussion` or `start-discussion-other-user` in the parent room;
- the creator to be a member of the parent and allowed to send messages there (apps are exempt from membership).

The new room takes its shape from the parent:

| Field | Value |
| --- | --- |
| type | `c` under a public channel, unless the channel belongs to a private team; `p` everywhere else |
| `encrypted` | the parent's, unless the request says otherwise; an encrypted discussion takes no initial `reply` |
| `topic` | the request's, or the parent's name — renaming the parent updates only a topic inherited this way |
| members | the creator, the invited users and, when started from a message, that message's author |

When the workspace forces encryption on private rooms, an unencrypted `p` discussion is rejected.

## The card and the quote

Creating a discussion posts a `discussion-created` system message, the **card**, whose `drid` is the new
discussion. The card shows the discussion's name, its message count (`dcount`) and its last message time (`dlm`);
messages saved in or deleted from the discussion update those fields, and renaming the discussion renames its card
(`propagateDiscussionMetadata.ts`).

When the discussion is started from a message, the card carries a quote of that message, and the same quote is
posted as the first message inside the discussion. In an encrypted parent the quote's text is replaced by
`Encrypted_message`.

The card is posted in the room that holds the origin message, or in the parent when there is no origin message.
Each discussion has one card: the counters update a single message per `drid`.

The card ties the discussion's lifecycle to the parent:

- deleting the card deletes the discussion;
- deleting the parent deletes its discussions;
- deleting a discussion strips `drid`, `dcount` and `dlm` from its card, which stays as a plain message;
- pruning a room deletes the discussions whose card is pruned, unless the prune is set to keep discussions.

## No nested discussions

A discussion's parent is never itself a discussion. The server rejects a `prid` that points at a discussion with
`error-nested-discussion`; when the request also names an origin message, the check that `prid` is the parent of
the message's room fails first, with `error-invalid-arguments`. One level keeps every discussion one step from the channel its members came from, and
keeps the parent's discussions list, deletion and prune rules simple: a room's discussions are exactly the rooms
whose `prid` is that room.

Clients follow the same rule. Starting a discussion from inside a discussion, from the message toolbar or from the
composer, offers the discussion's parent as the parent (`room.prid || room._id`), so the result is a sibling of
the discussion you are in, never a child.

## A discussion started from a message inside a discussion

With channel **C** and its discussion **D**, starting a discussion from a message in D creates **D2** with:

- `prid = C` — D2 belongs to C, like D. The server accepts this pair because it compares `prid` with the parent of
  the room holding the origin message, not with that room itself;
- `pmid` = the message in D;
- its card, with the quote, in **D**, next to the message it quotes.

D2 is **listed in C**, not in D. A room's discussions list (`chat.getDiscussions` →
`findDiscussionsFromRoom` in `apps/meteor/server/api/lib/messages.ts`) takes the room's child discussions by
`prid` and returns their cards wherever they were posted. So C's list shows D2 through the card that lives in D.

Why the card stays in D instead of moving to C:

- the card gives D2 its context: it sits next to the message D2 was started from;
- a second card in C would leave one of the two counters stale, since only one card per `drid` is updated.

The composer's discussion action sends no origin message, so a discussion it creates from inside D gets its card
in C, like any discussion created directly in C.

## The discussions list

The list is a contextual bar in the parent room. It is hidden inside discussions (`useDiscussionsRoomAction`),
since a discussion has no children.

While open, the list adds cards streamed into the room it belongs to. A discussion whose card lives in another room,
like D2 above, appears in C's open list when the list is loaded again, and its counter there refreshes the same way.

## Known gaps

- Prune protects origin messages only in the parent room: it looks up the parent's discussions and keeps their
  `pmid`. The origin of a discussion started from a message inside D lives in D, so neither C's prune nor D's
  protects it.

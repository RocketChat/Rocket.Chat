# Unread state

How a user's subscription to a room records what they haven't seen, and how a message reaches it.

## Two places, two states

A subscription tracks unread activity for two places separately:

- **The room feed**: the room is highlighted, and counters hold unread messages, user mentions and group
  mentions. Opening the room clears them.
- **Threads**: a list of threads with unread replies, with separate lists for the ones that mention the user or
  the whole room. Opening a thread removes it from them. "Mark as read" clears both places.

The number on the sidebar badge adds the room's unread count and the number of unread threads, so one message
must be counted in only one of them for a given user.

## Who gets what

| Message | Room state | Thread state |
|---|---|---|
| Sent to the room | every member except the sender | none |
| Thread reply | highlighted, without counters, for the users it mentions or highlights and for the thread's followers; on a first reply those are only the author of the parent message, or both members of a direct message | thread followers, and the users it mentions or highlights |
| Thread reply also sent to the room | every member except the sender is highlighted; the counters go up only for members it gets no thread state for | same as a thread reply |

A thread reply also sent to the room shows in the feed as a one-line preview that opens the thread. Members who
don't follow the thread see it there and the room clears when they open it. For followers and mentioned users it
stays unread in the thread, where the full reply is, until they open it.

A thread's followers are everyone on its follower list once the reply is stored: anyone who followed it before,
even before it had replies, plus the author of the parent message on the first reply or when nobody follows it,
and both members on the first reply in a direct message.

The room state hook runs before `reply()` stores the reply and gives the thread state, so `getThreadUnreadUserIds`
(in `apps/meteor/server/lib/messaging/threads/threadFollowers.ts`) works this set out from the parent message
instead of reading it back. A change to who `reply()` gives the thread state to has to be made there too, or the
same users get both a room counter and a thread entry for one reply.

Whether a message raises the counters at all depends on the `Unread_Count` settings, one each for rooms, direct
messages and omnichannel. By default every message counts in direct messages and omnichannel, while in other
rooms only mentions do; the room is highlighted either way.

# Unread state of thread replies

How a reply in a thread changes what members see in the sidebar.

## Who a thread reply reaches

A thread has **followers**: the author of the parent message, the users who replied or chose to follow it, and the users a reply mentions. A reply marks the room as unread (highlighted) for its followers and adds the thread to their unread threads, which the sidebar shows as a thread badge. Followers are notified according to their notification preferences.

A reply that is also sent to the channel is a room message too: the room's unread rules apply to every member, and followers get it as an unread thread instead of a room counter.

## Members who don't follow the thread

By default, a reply sent only to the thread leaves the other members' rooms untouched. A busy thread doesn't light up the room for everyone.

With **Mark the room as unread for members who don't follow the thread** (Administration → Settings → Threads) enabled, the reply also highlights the room for every other member, the same way a room message does. It stays a highlight only:

- the unread counter doesn't change, so the badge and the "jump to first unread" marker still count room messages;
- members who don't follow the thread get no notification and no thread badge;
- a room the member hid stays hidden;
- members who ignore the sender are left out, as for room messages;
- only active members are highlighted: banned users and pending invitations are left out.

Reading the room clears the highlight.

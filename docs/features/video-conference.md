# Video conferences

How a conference is modelled on the server: who belongs to it, how it ends, why its chat is a separate
question from the call itself, and how a room keeps a stable address for its conferences — and how the window
that renders it is put together.

This is the model, not the mechanism. Names of functions and constants are deliberately absent — read the code
for those.

## Membership is not presence

A conference holds a list of **members**. Being a member authorizes joining the call, and it never expires.
Being *in* the call is a separate state on the same entry, and the two are recorded independently: a member who
joined and left keeps their membership and their place in the call's history, and can walk back in.

Membership is granted by being called, by being added, or by joining. It is **not** room membership, and it
grants no room access. Someone added to a call started in a DM is a member of that call without ever seeing the
DM. That asymmetry is deliberate, and most of what follows is a consequence of it:

- Access to a conference is membership **or** access to a room the conference lives in. Checking only the room
  refuses people their own call.
- Broadcasting the end of a call has to reach members who have no subscription to walk.
- A notification can only carry a room the recipient can actually open.
- The call's chat may be unreadable to some of the people in the call. See [Chat access](#chat-access).

## Leaving, and how a call ends

A call ends when nobody is left in it. Never because one participant asked — declining and leaving both write
only to the member's own entry.

Departures arrive two ways.

**Reported.** The call window says so as it closes. Fast and accurate, and it usually works — but it needs a
live client talking to a live server, and neither is guaranteed. Reports are also duplicated by design: more
than one thing may notice the same departure, so recording one twice must not move it.

**Inferred.** Everything the report cannot cover: a crashed tab, a closed laptop, a dead battery, or the
workspace being down while the call carries on in the provider. Providers run as separate services, so a call
outlives the workspace that started it, and people leave during the outage with nothing able to say so.

What all of those have in common is that renewals stop. So presence is modelled as a **lease** the call window
keeps renewing, rather than a departure it promises to report.

### Leases

A client in a call renews its lease on a timer. A lease unrenewed for long enough is swept, and the member is
recorded as gone.

Three rules make this honest:

**A departure is stamped with the last evidence, never with the moment of the sweep.** A laptop that closed at
10:00 and is swept at 10:03 left at 10:00. Anything else writes a call history saying people stayed until the
cron happened to run — and a call recovered after a long outage would add the whole outage to everyone's
history.

**A renewal undoes an inferred departure, and only an inferred one.** A lease given up on while the window was
in fact alive was simply wrong, and the window still talking is the correction. A member who *reported* leaving
is never revived this way: a heartbeat still in flight behind them must not put them back in the call.

**A restart waits out a full lease before believing itself.** Read from the database, "everyone left" and "we
were not here to be told" are the same picture — every lease is expired either way. In a multi-instance
workspace this costs nothing, since the instances that stayed up were never absent.

Leases only apply where the call renders inside Rocket.Chat. A call handed off to the provider's own page never
heartbeats, so sweeping it would end a live call; those are cleaned up by the long-running expiry instead.

### The grace period

An emptied call is not ended on the spot. A page-hide fires on a reload exactly as it does on a close, and the
two are indistinguishable, so ending immediately meant refreshing the call window killed the call. Emptiness is
confirmed after a short wait, which a rejoin cancels by simply being back. That also absorbs a network blip.

## Ringing

A ring is one-shot and short-lived. A client gives an incoming ring a few seconds before it gives up, which is
what separates "their phone is ringing right now" from "they were rung and did nothing" — and that distinction
is what decides whether ringing again is offered.

Because a ring can be missed, it cannot be the only way to reach a call. A separate list answers "what is
running that I could join", so a call is reachable without having caught its ring. That list offers a call when
the reader is a member, or is *in* the room it belongs to — room membership rather than room access, so a call
in a public channel they never joined stays out of their sidebar.

Ringing a batch is bounded. The bound is a property of the broadcast, not of the conference: each recipient is
a separate send. Adding participants is capped at the same number, which is what stops an add from silently
ringing only part of itself.

A direct call does not ring at creation. Creating a call is not asking anyone to answer it — the caller is
still choosing a camera, and answering into an empty room is worse than waiting. The ring goes when the caller
actually arrives.

## Chat access

A conference's chat lives in the room the call started in, or in a discussion the chat was moved to. Since
membership grants no room access, some members may be unable to read it.

Surfacing those members is the point. The remedy is a real choice with consequences, so it is offered when it
matters rather than forced on whoever adds a participant, and the caller always names which remedy to apply —
nothing infers one.

Both remedies give something away:

| Remedy | What it costs |
| --- | --- |
| Invite them to the room | Exposes the room's whole history to someone who was outside it |
| Move the chat to a discussion | Leaves the earlier history behind for everyone already there |

Exposing a private room's history is the bigger step, so private rooms and DMs lead with the discussion, and
public rooms — whose history is already open — lead with the invite. A room that cannot take new members leaves
the discussion as the only option. When a room cannot do what was asked, the answer is a refusal rather than
silently doing the other thing.

Deciding who lacks access is mostly one subscription read for every member at once. Rooms whose access can come
from outside their own subscriptions — team-owned channels, discussions inheriting from a parent, rooms
carrying ABAC attributes — are asked one at a time instead: getting one of those wrong is worse than the extra
reads, and conferences are small.

## Naming a call

A group conference has a name of its own, which the creator may set while it runs — only the creator, since a
title anyone could rewrite is one nobody can rely on.

A direct call has no name. It is named after a person, and which person depends on who is looking: whoever
started it, unless that is the viewer, in which case whoever else is on the call. The creator rather than
"the other member", because a direct call can hold more than two people and the one who matters to a newcomer
is whoever brought them in.

The name ordinarily comes from the viewer's own subscription, since a DM is named per side. A member added from
outside the DM has no subscription to read, and the room cannot help — a DM room carries no name of its own —
so naming the call after whoever brought them in answers the question they actually have: who is calling.

## Busy status

Members are marked busy for the duration of a call. It is a *claim* rather than a status: the status it
displaces is stashed and handed back when the claim ends, so someone who set themselves away before the call is
away again after it. A status set during the call is queued the same way rather than displayed.

Claims are keyed, so a conference's claim and a voice call's nest rather than clobbering each other.

The claim is released when the member leaves — including when leaving was inferred. A status left on busy by a
crashed tab is exactly the kind of thing nobody thinks to fix by hand.

Nothing about presence is allowed to fail a join. It is a courtesy; joining is not.

## Conference links

A conference exists only from the moment someone starts it, and its address is its id, so a room has nothing
stable to hand out for a meeting that recurs. A **conference link** is that: a named record owned by a room, with
an address of its own: three random words, joined by hyphens. The address says nothing about the link's title or its
room, so it neither tells anyone which links exist elsewhere nor gets handed to another link, and it stays when the
link is renamed.

A link's address lives under a path of its own, apart from the conference addresses, so the call window can tell
which one it was given. With nothing live, the link's address shows the screen to start its conference; once one
runs from the link, the window moves to that conference's own address, and from there it is like any other
conference: joined, left and reloaded through the same endpoints.

Links are created and started only with a provider that runs calls inside Rocket.Chat; see
[native video conference](native-video-conference/README.md#conference-links). A link belongs to the provider it
was made for: with another one active it cannot be started, and reading it says so. Omnichannel rooms have none.

### Who may do what

Starting a conference from a link is starting a conference in its room, under the same rule: the right to manage
calls in that room, held globally or for the room, and the right to post there. Creating, renaming and deleting
links takes access to the room and the `manage-conference-links` permission for it, held by its owners and
moderators and by admins. A direct message has no owner or moderator, so there everyone in it manages its links,
and so does anyone holding the permission, admins included, without being in it. Creating one also takes the right
to start there, which someone outside the DM lacks. There is no rule reserving a link to whoever created it.
Seeing a room's links takes access to the room.

Someone who may not start a link's conference and opens it while nothing runs is told it has not started yet. The
window moves to the conference when someone starts it.

A link is read and started through endpoints of its own, which answer about the link — its live conference if any,
and whether the reader may start one — and never stand a link in for a conference. The conference endpoints are
the same as for a conference started anywhere else.

### One live conference per link

A link has at most one live conference at a time. Starting from a link that already has one answers that one, and
two starts at the same moment end in a single conference: the second is refused as a duplicate, and answers the
one that won.

A conference started from a link is a group conference named after the link, and it records the link, since a
direct call has no name of its own to carry the link's. Ringing is chosen on the preflight and the call message is
posted, as for any start. In a direct message, one-to-one or group, the ring goes the way a direct call's does:
when the starter arrives in the call, to the other members never asked before, and only once. The room is told of
the conference as soon as it starts, before anyone has joined it.

### Renaming and deleting

Neither touches a running conference: it keeps its title, and those in it stay, at the conference's own address.
A rename keeps the link's address, so every copy of it handed out goes on working; a delete stops the address at
once. Deleting a room deletes its links, and deleting a user deletes the links of their one-to-one direct
messages along with those rooms.

### The room header

Whenever the room has more than a call to start, the room header's video call button is a split button: the
camera starts a call as the plain button does, and the trigger next to it opens a menu of **Start new**,
**Conference links** with a provider that runs calls inside Rocket.Chat, and **History** where the license carries
call history, with any provider. The last two open the room's calls panel on its Links or History tab, and the
panel shows only the tabs the room offers, with a skeleton until it knows which. Members who may not start a call
get a single button that opens the menu, for the panel, and so does everyone in a room where a call cannot start
now (read-only, archived, not joined): the menu then has no Start new, and the Links tab no Create link. Where the
room offers neither tab, and in omnichannel rooms, the button only starts a call, disabled with the reason where it
cannot.

A type of room with video calls disabled in the settings has no video call button, and so no links. The call history
stays reachable there from a **Calls** entry in the room's kebab menu, which only those rooms have.

The Links tab lists the room's links, each marked while a conference runs from it. Opening a link opens its
address in the call window; its row also copies the address and, for those who may, renames or deletes the link.
Those who may create links do so from the tab's footer.

A conference starting or ending in the room shows on its link as the room is told of it. Someone else creating,
renaming or deleting a link shows the next time the room's links are read, not before.

## The conference window

The call does not open a page inside the workspace. It opens a window of its own, which is why it establishes
its own viewport box rather than taking a height from an ancestor, and why it carries two things the workspace
would otherwise have given it.

### A dark window with light rooms inside it

The document is pinned dark for as long as the conference is mounted. A call surface is dark in every product
that has one, and light controls over a black video tile read as a bug rather than as a light theme. The pin
paints the *document* rather than the window's own subtree, because half of the window's controls are not in
that subtree: every menu, popover and modal portals to `document.body`, and a scoped palette would leave those
in the reader's theme, floating over a dark call. High contrast outranks the pin — unlike light and dark, it
answers a legibility need rather than a taste.

What the panels beside the call carry is not call surface, though: it is room UI — a chat, a members list, a
thread. Those are read the way the reader reads the rest of Rocket.Chat, so a second rule hands the preference
back to whichever subtrees ask for it by class, winning over the pin by specificity.

### Its own modal region

Modals render into the nearest region, and the application's is mounted at the app root — outside this tree,
where a modal of the conference's would be cut off from the providers it was written under. The window mounts a
region of its own, which keeps such a modal inside the conference's React tree while the DOM still goes through
the modal portal. The voip popout window is arranged the same way.

### Docked panels, and sheets

A panel beside the call is a column that animates its width to zero to close, so its contents slide out rather
than reflowing on the way. It is a sibling of the call area and sits *above* the call's top bar, never inside
it, so opening one never reflows the bar.

A small window has no room to split. Below the `md` breakpoint there is no width for a column beside the call;
a phone in landscape has the width but not the height, and docking there leaves the call a third of a short
screen and the chat a message list two lines tall above its own composer. In both cases the panel stops being a
column and becomes a **sheet** that rises over the whole window, the way a phone shows a screen that owns your
attention until you dismiss it. A hair of the call is left showing around it, so it reads as something laid
over the call rather than as the window's new contents.

Because the two cases are told apart by height as well as width, the breakpoint alone is never the question
asked.

## Providers that run inside Rocket.Chat

A provider that declares `embedded` has no page of its own: its call is mounted inside the conference window. LiveKit
is the one built in; see [native video conference](native-video-conference/README.md).

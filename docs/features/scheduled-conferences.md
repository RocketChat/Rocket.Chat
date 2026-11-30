# Scheduled conferences

A conference can be booked before anyone starts it, so that a calendar invitation can carry its link — and, optionally, a number SIP devices can dial. Today the booking comes from an Outlook add-in; nothing in the model is specific to Outlook.

Scheduled conferences only exist on the internal Pexip provider.

## Booking

Every booking picks a **profile**: the kind of conference it will be. Until workspaces manage their own, there are four, offered in this order:

| Profile | Call | Dial-in number | Permissions |
| --- | --- | --- | --- |
| Audio Conference | audio only | no | `schedule-conference-audio` |
| Video Conference | video | no | `schedule-conference` |
| Audio Conference with SIP dial-in | audio only | yes | `schedule-conference-audio`, `schedule-conference-sip-alias` |
| Video Conference with SIP dial-in | video | yes | `schedule-conference`, `schedule-conference-sip-alias` |

Audio and video are granted separately, so someone can be allowed one without the other. The dial-in profiles also need *Add SIP alias* on. Each profile's name is a setting under *Pexip → Outlook Add-in*.

The add-in asks three things, identifying the person booking by email address:

1. **What may this person book?** The profiles they hold the permissions for — none at all unless there is an active user with that address, Pexip is enabled and a room is named in *Pexip → Persistent Chat → External room*.
2. **Which invitees have accounts?** Of the addresses it sends, the ones that belong to active users other than the requester, with their names. Only they can be made hosts. Someone who may book nothing is told nothing, so the question cannot be used just to find out who has an account.
3. **Book it.** The request — the requester's address, the invitees' addresses, which of them host, the profile and an optional title — is stored as it arrived, together with what the profile meant: audio or video, and a reserved number if it has dial-in. The booking's discussion is created at the same time, off the external room and owned by the requester. It is named after the title, or otherwise as any conference chat is, after its room and the requester. No conference exists yet. The answer is the link, the number and a guest PIN if the profile has dial-in, and the text to put in the invitation.

The invitation text comes from one of two templates under *Pexip → Outlook Add-in*, one for bookings with a number and one without, so each workspace words it its own way. They are filled in on the server; `{url}`, `{sipAlias}` and `{guestPin}` stand for the link, the number and the guest PIN, and `{hostname}` and `{scheduledConferenceId}` for the workspace's host and the booking, which the answer also carries. The default templates use those two to link through `go.rocket.chat`, which sends the reader on to the booking's link here and offers to open it in the desktop app instead. That link only reaches workspaces served at the root of their host.

Asking for a profile the person may not book is refused outright, rather than booked as something else.

> All three requests are currently answered without authentication, for a demonstration. Anyone can book on behalf of any address; the rate limit is the only brake.

## The booking is never consumed

A booking is not a conference. It is the recipe every conference started from it is built from, and it is kept for good:

- the link keeps working after a conference ends — the next person to follow it starts a fresh one;
- every conference started from it shares the booking's discussion, so the conversation carries over from one meeting to the next. If that room has been deleted, the next conference gets a new one, which then takes its place;
- a dial-in booking's guest PIN is drawn once, when it is booked, and every conference started from it takes that PIN instead of one of its own, so the PIN on the invitation keeps working. It also takes precedence over a fixed guest PIN set for the workspace. Bookings without dial-in get no PIN of their own: whoever follows the link is let in by Rocket.Chat, which fills in the PIN for them;
- a reserved number stays reserved forever. Ordinary conferences borrow a number for their lifetime and give it back when they end; a booked number is never handed to any other conference, and never reserved twice.

At most one conference runs for a booking at a time.

## Starting the conference

The first of these to happen starts the conference; every later one joins it:

- someone signed in to Rocket.Chat follows the link;
- someone opens the alias link (`/conference/<number>?scheduled=1`) for a booked number;
- a SIP device dials the booked number.

Whichever it is, the conference is built **on the requester's behalf**: they are its creator, and therefore its host, even if they are the last to arrive. The invitees the booking named as hosts are hosts too, if their address belongs to an active user when the conference starts; Pexip gives them the host PIN as it does the creator. Everyone else is a guest — any signed-in user who has the link may join.

An audio booking makes an audio-only conference: Pexip is told so when it asks how to set the conference up, and everyone joins without video. Bookings made before profiles existed are video.

The conference lists the requester and every invitee or host with an account as members from the moment it starts, so it shows who has not arrived yet. The conference hangs off the external room and uses the booking's discussion. Invitees whose address belongs to an active user are added to it when the conference starts, and anyone else is added when they join. The invitee list is matched against users each time a conference starts, so someone who gets an account after the booking is still picked up. Nobody is rung.

The title is the booking's, or the number when it has none; with neither, the room names the conference, as for any untitled one. A booking without a number never gets one, even on a workspace that gives every other conference a temporary number.

## The Outlook add-in

The add-in ships with the workspace: a task pane under `/outlook-addin/` and a manifest the workspace generates at `/outlook-addin/manifest.xml`, pointing at itself. The manifest is the XML kind, because on-premises Exchange accepts no other, and it asks only for what every supported Exchange Server's webmail offers. An Exchange admin installs it from that URL, through the Exchange admin center or `New-App -Url`.

In a meeting the organizer is editing, a button opens the task pane. It asks the workspace which profiles the organizer may book and offers them in a list. Below it, it lists the attendees who have Rocket.Chat accounts, each with a choice to make them a host. Outlook on Exchange does not say when attendees change, so the pane reads them again whenever the organizer comes back to it. On confirmation it books the meeting with the chosen profile, the event's attendees and subject, and the chosen hosts. It then appends the workspace's invitation text to the end of the event body, with every link in it clickable.

Every text the add-in shows is a setting under *Pexip → Outlook Add-in*, so a workspace words it in whatever language it uses.

The page itself is settings too: its HTML, its stylesheet and its behavior script, each defaulting to what ships in `private/outlook-addin/defaults/`. The page is split in two layers:

- **The library** (`taskpane.js`) is fixed. It publishes `window.RocketChatAddIn` — the texts, reading the organizer, attendees and subject, the three scheduling requests, and appending to the event body — and runs nothing by itself. It never touches the page, so a rewritten HTML is not bound to any element.
- **The behavior script** (`behavior.js`) is the workspace's. It does everything that happens on the page, built on the library; the default is the flow described above.

All of them are served uncached but tagged, so an edit reaches the next pane that opens without costing a download when nothing changed. The behavior script runs on the workspace's own address, with the same reach as the custom scripts under Layout. Clearing any of these settings restores its default. The manifest's texts — the add-in's name and its toolbar button — are copied into Outlook when the add-in is installed, so changing them takes installing it again.

## Showing the add-in inside Outlook on the web

Outlook on the web shows an add-in inside an iframe, while the workspace refuses to be framed by anyone. The add-in's own pages, under `/outlook-addin/`, are the exception, and only for the webmail origins listed in *Pexip → Outlook Add-in → Outlook on the Web Addresses*. With none listed they stay as unframeable as everything else. Those pages may also load Office.js from Microsoft's CDN, which is the only place an add-in is allowed to load it from.

## Not covered yet

- Editing or cancelling a booking: once made, it never changes.
- Invitees without an account can only take part by dialling the number; the link requires signing in.

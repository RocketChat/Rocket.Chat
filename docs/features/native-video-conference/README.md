# LiveKit native video conference

LiveKit is a **native provider of the Video Conference feature**: the camera button starts a LiveKit call the same
way it starts a Jitsi or Google Meet call, but the call runs inside Rocket.Chat's own
[conference window](../video-conference-persistent-chat/README.md) instead of at the provider's page. How to deploy
LiveKit next to Rocket.Chat is in [deployment.md](deployment.md). The feature as a whole (providers, the message
block, ringing) is described in [video-conference.md](../video-conference.md).

## Where the call runs

The call is mounted by the conference window's composition root, around the window, and nowhere else:

- The window looks up the component registered for the call's `providerName` (`embeddedCallProviders`, filled at
  client startup) and wraps itself in it. Core code never names LiveKit; the registration line does.
- The LiveKit component connects once the window has joined, and provides the call contexts from
  `@rocket.chat/ui-conference` (call state, call actions, devices, diagnostics). The window's
  header, stage and controls read those contexts directly: no portal, no state pushed back up to a parent.
- The tree is the same before and after the join, so connecting never remounts the window.

The LiveKit client is its own package, `@rocket.chat/ui-livekit`, loaded lazily so the SDK stays out of the bundle for
every other provider.

Because the call only renders in the window, the server registers the provider only when LiveKit is fully configured
**and** `VideoConf_Conference_Window_Enabled` is on. A provider in the registry is one the camera button offers, and
offering one that has nowhere to render turns a misconfiguration into a silent, audio-only call.

LiveKit is also sold apart from the rest of video conferencing: it needs the `video-conference-native` license module
on top of `videoconference-enterprise`. The provider is registered only while the license includes it, and is withdrawn
as soon as a license without it is applied, no restart needed. `video-conference.callConfig` checks it too, since a call
started while it was licensed outlives the license: from then on nobody can join or rejoin it.

## Settings

Under **Video Conference → LiveKit** (the `video-conference-native` module):

| Setting | Purpose |
| --- | --- |
| `VideoConf_LiveKit_Enabled` | Master switch. |
| `VideoConf_LiveKit_Url` | The `wss://` address clients connect to. Not public: clients receive it with their token. |
| `VideoConf_LiveKit_Api_Key` / `VideoConf_LiveKit_Api_Secret` | Used to mint participant tokens locally (HS256). |
| `VideoConf_LiveKit_Token_TTL` | Token lifetime in hours (default 6). A participant cannot stay in a call longer than this. |

Changing any of them re-evaluates the provider registration; no restart is needed.

## Presence and authorization

- **The roster is the only record of who is in a call.** There is no server→LiveKit control path: no admin token,
  nothing that asks the SFU who is in a room. Presence is held by the same
  [leases](../video-conference-persistent-chat/README.md#knowing-who-is-still-in-the-call) every provider uses. Asking
  LiveKit as well meant two records that could disagree, and the disagreement is worse than the staleness it would fix.
- **Credentials follow conference access, not room access.** `video-conference.callConfig` authorizes
  with `canAccessConference`, like every conference endpoint. A member added from outside the room (the third person
  in a DM call) has no subscription to check, and checking for one refused them their own call.

## Devices

The preflight is where devices are chosen, and the choice is remembered per account (`useCallDevicesInitialState`).
Changes made during a call are written back to the same record, so the next preflight starts from them.

- **Chosen devices and resolution are capture defaults, not capture options.** `audio`/`video` on the room only
  describe the track published on the way in; a call joined muted would drop the chosen microphone with the `false`.
  The capture defaults are read every time a track is created, so a camera first turned on mid-call opens at the
  chosen resolution.
- **The room is asked which device is in use.** The app's device store is only written from inside a call, so on arrival
  it answers with the first device the browser enumerated. The call listens for `ActiveDeviceChanged` and corrects the
  store from `getActiveDevice`, which is the device obtained rather than the one requested.
- **The preflight camera is a LiveKit track**, opened at the same capture preset the call will use. What the call
  sends can be a smaller simulcast layer than that.

## Send resolution

The camera menu offers *Auto / 1080p / 720p / 360p / 180p*, and the local tile shows what is actually being sent
(the tallest `outbound-rtp` layer). The encoder picks simulcast layers for the bandwidth available, so the two differ.

Choosing restarts the camera at the new preset, and the choice is remembered only once the restart succeeded. Chosen
with the camera off, it is remembered straight away and applied when the camera comes back on.

## Noise cancellation

The microphone menu offers *Off / Standard / Advanced*: no filter, the browser's `noiseSuppression`, or RNNoise
(`@sapphi-red/web-noise-suppressor`) in an AudioWorklet. The browser's filter is the default, since it is what calls
had before there was a choice.

- **RNNoise never runs on top of the browser's filter.** Two suppressors in a row eat into the voice, so choosing it
  first restarts the microphone with `noiseSuppression: false`, and the room's audio capture defaults follow the
  choice so a microphone opened later starts that way. The restart passes every constraint the track has: the ones
  passed replace them all, and without the device the restart opens the browser's default microphone.
- **RNNoise gets its own 48 kHz `AudioContext`.** It was trained at that rate, and the room's context runs at the
  output device's, often 44.1 kHz.
- **It fails rather than sends silence.** A context the browser keeps suspended (no user gesture yet in this window), or
  one the browser cannot feed a microphone into at another rate (Firefox), would publish a silent track. The processor
  throws instead and the call falls back to the browser's filter. A failure at the start of the call keeps the choice
  on offer, since choosing it from the menu is the gesture it lacked; a failure the reader asked for hides it.
- **The workspace serves the files** at `/video-conference/rnnoise/` from the installed package, by its package exports,
  so clients never reach a third party. About 125 KB gzipped, fetched the first time it is chosen; the WebAssembly is
  kept for the page. The URLs carry no version, so the files are revalidated (`Last-Modified`) rather than cached for
  a while: an upgrade would otherwise pair a new client with an old worklet.
- **A browser that cannot run RNNoise** (no AudioWorklet) never tries: a remembered *Advanced* runs, and shows, as
  *Standard*.

## Screen audio

A screen is shared with its audio whenever the browser's picker lets it through: the picker is asked for both, and
the sharer decides there, per share, with the picker's own "share audio" choice. Some browsers and some sources (a
window, in most) offer no audio at all.

- **The audio is its own track** (`screen_share_audio`), played for everyone else with the rest of the call's audio.
  It is never played back to the sharer.
- **The sharer can mute it** from the corner of their own screen, large or thumbnail, without stopping the share.
  Muting keeps the track published, so unmuting needs no new prompt.
- **A share is whole or absent.** The screen and its audio are published together; when either cannot be, the other
  is withdrawn and the capture stopped, so a share never stays listed after its capture ended.
- **A share started without audio offers no mute control.** Audio cannot be added to a capture the browser already
  granted; the sharer has to stop and share again.

## Drawing on a shared screen

Whoever shares a screen can draw over it, from the pencil in the corner of their own screen while it is on their
stage: a pen, a circle, a rectangle, a line and an arrow, in red, blue or yellow, an eraser that takes out a whole
shape, and *Clear all*. Everyone else sees the drawing over that screen, large or as a thumbnail, while it takes form.

- **Only the sharer draws.** A message does not say whose screen it is for: ink is kept under whoever sent it, and
  shown over that person's screen and no other.
- **A shape is made of fractions of the picture, not of pixels.** Each point goes from 0 to 1 across the shared
  picture, the line is as thick as a fraction of its height, and the drawing is letterboxed exactly as the picture is.
  A shape therefore covers the same content in every window, layout and thumbnail. Each client takes the picture's
  size from the video it is playing, because the encoder can send a smaller picture than the one captured.
- **The colours are base colours, not themed ones**, so the drawing is the same for everyone whatever their theme.
- **A shape is sent while it is drawn**, again and again under the same id, each time replacing the one before. A pen
  stroke too long for one packet carries on as a new shape from where it stopped.
- **A drawing lasts as long as its share.** Nothing is stored: when the share ends it is gone for everyone. The
  sharer's client sends it again to whoever joins while the share is on, since the data channel does not replay.
  Ink from someone who is not sharing a screen is dropped: the end of a share and the last of its ink travel apart,
  and ink arriving second would otherwise wait for that person's next share.
- **A shape belongs to one pointer and one tool.** A second finger, or a palm resting on the screen, neither moves
  nor ends the shape being drawn, and a shape still being drawn when its tool is put down stays as last sent.
- ***Stop annotating* puts the tool down and clears the drawing** for everyone, so a drawing is only on screen while
  its sharer is annotating. The colour stays chosen for the next time.
- **Drawing and zooming take turns.** While the sharer holds a tool, their screen offers no zoom buttons and no
  gesture zooms it; while it is zoomed, the pencil is gone until it is back at 100%. So a drag over the screen either
  draws or moves around it, never both. Whoever else zooms into the screen sees the drawing zoomed with it, on what it
  marks.
- **Fullscreen only shows the drawing.** The pencil is gone there and a tool held before does not draw, so the screen
  zooms as anyone else's does. Left zoomed, it stays that way out of fullscreen, with the tool still not drawing,
  until it is back at 100%. A menu opened over a fullscreen screen would open behind it, out of sight.

## Pinning

A participant can pin one person, themselves included, to see them large. The pin belongs to that call window alone:
nothing is sent to the server or to the other participants, and nobody else's stage changes.

- In Sidebar and Spotlight the pinned person replaces the active speaker as the large view. In Grid, and in Spotlight
  while a share is live, the stage takes the sidebar arrangement while the pin lasts, and the layout setting stays as
  chosen.
- A pin takes the stage over screen shares too: while someone is pinned, every share is a thumbnail at the head of
  the strip, a share that starts joins them there, and choosing a share from its thumbnail ends the pin.
- When the pinned person drops out of the call's video, the stage carries on unpinned. If they are back within 30
  seconds, as after a reconnect or a reload of their window, the pin applies again; otherwise it is forgotten.
- Changing layout or opening a panel keeps it; leaving the call, the call ending or reloading the window clears it.

Screens follow the same rule: the reader's choice holds. With nothing chosen, the share that started last is on the
stage. A share pinned from its thumbnail, or from the sharer's row in the People panel, stays there whatever starts
after it. Unpinning the share on the stage, chosen or not, returns the reader's layout: shares then lead the grid's
cells or the sidebar's thumbnails (Spotlight draws none; they are pinned from the People panel), and a share that
starts joins them, until the reader pins one or nobody is sharing anymore. One pin holds at a time: pinning a person
ends the choice of screen, and pinning a screen ends the person pin.

Tiles offer the control on hover and focus, and always on a touch screen, except tiles narrower than a strip
thumbnail, which only show the mark; the People panel offers it for everyone in the call's video, including people the
layout does not draw.

## Keyboard shortcuts

| Shortcut | Does |
| --- | --- |
| `Ctrl + D` (`⌘ + D` on a Mac) | Mutes or unmutes the microphone. |
| Hold `Space` | Push to talk: opens a muted microphone until the key is let go. Off until turned on. |
| `Ctrl + E` (`⌘ + E` on a Mac) | Turns the camera on or off. |
| `Ctrl + Alt + H` | Raises or lowers the hand. |
| `Ctrl + Alt + C` | Shows or hides the chat. |
| `Ctrl + Alt + P` | Shows or hides the participants. |

They are registered in the shortcut registry under the `conference` scope, which the conference route makes the active
one, so they exist only in the call window and the workspace's shortcuts do not fire there. The panel shortcuts belong
to the window and work for every provider; the rest need a call running in the window, since a provider's own page
keeps its own controls.

- **None of them works while typing**, in a field or with a modal open, like the workspace's own shortcuts.
- **The `Ctrl + Alt` shortcuts follow the letter, then the key.** A press that reports the letter is matched by it, so
  the shortcut is on the reader's own H, C or P whatever the layout. A press that reports anything else (a Mac with
  Option held reports the symbol Option types, and a Cyrillic or Greek layout its own letter) is matched by where a
  QWERTY keyboard has the letter. tinykeys matches a binding against either, and has no way to ask for one only when
  the other is missing, so each shortcut is two bindings and the second stands down when the first can answer. It runs
  one binding per press, the first that matches, so the second is registered as a `fallback`, which the registry
  binds after everything else: a press that reports H on the key QWERTY gives to P is the hand's, not the
  participants'.
- **`Shift + ?` lists them**, registered a second time under `conference` since the workspace's is not active here.
- **Push to talk is a preference**, kept with the rest of the call preferences and turned on from the microphone menu.
  Space already scrolls and presses whatever has the focus, so it is not taken until asked for, and even then a button,
  a menu item or a field that has the focus keeps it.
- **Push to talk is not the mute button held down.** It asks the provider for the microphone's state outright rather
  than toggling it, so a tap shorter than the time the microphone takes to open still ends muted, and it is never
  remembered as how to arrive at the next call. Losing the window's focus counts as letting go, because a key
  released in another window is never reported. The registry hears the key come up as well as go down (`useHoldShortcut`),
  even if other modifiers are held and focus moves within the conference window; blur handles leaving it.

## Background effects

The backgrounds panel (beside the call; a dialog over the preflight) shows the participant's own camera above an
*Enable effects* switch and one choice: *Light*, *Medium* or *Strong* blur, a preset picture, or a picture of the
participant's own. Beside the call, the preview and the switch stay in view while the choices scroll. The switch turns the last effect
used back on (*Medium* blur for someone who never used one); choosing an effect turns effects on. The camera menu's
*Background* section only leads to the panel. Processing is `@livekit/track-processors` on the participant's device:
MediaPipe's selfie segmenter model finds the participant, and the library blends its mask into the frame.

- **Remembered per account in this browser,** with the other call preferences, along with the effects used before:
  what the switch turns back on, and what takes over when a picture in use is removed (the last of them still
  available). A choice made with the camera off is remembered at once; one made with it on, once it is in place. A
  failure leaves the remembered effect alone.
- **A camera that starts with an effect chosen never sends the others a frame of the room.** Such a camera (on
  arrival, or turned on with an effect chosen since) is opened, given its processor and published only once that
  processor has produced a frame; until then the camera button is busy, the self tile says the effect is starting and
  the backgrounds panel holds its choices, as it does during a switch. A camera still starting when the call is left is
  stopped at once and never published, in that call or the next. A camera turned back on with a processor that has
  already produced frames, and whose effect is still the one chosen, goes through LiveKit's own unmute, since that
  processor sends no unprocessed frame when restarted. Changing effects keeps the old one until the new one is ready,
  and keeps it if the new one fails.
- **An effect chosen for a camera asked for without one takes over once it is ready.** The others receive that
  camera's untreated frames until then, whether it was already on or still starting when the effect was chosen: it
  goes out as it was asked for.
- **Pictures cannot fail the processor later.** Every picture, preset or the participant's own, reaches the processor
  as a copy that is known to decode and stays loadable for the rest of the page, since the processor loads its picture
  again whenever the camera restarts. The library is patched (`.yarn/patches`) so that a picture that does not load
  fails the start, where it would otherwise pass the camera through unprocessed.
- **Failures:** an effect that is not in place within the start limit fails with a toast; if it was starting the
  camera, the camera stays off and effects are off for the call. The limit counts from the request for the files to the
  first frame, but not the browser asking for the camera, and it holds while the library is still loading its files:
  whatever the library finishes afterwards is taken off the camera again. A running effect that stops producing frames
  turns the camera off with the same toast, and only then is taken off the camera, so a camera that cannot be turned
  off keeps sending nothing. Only time on a visible page counts for either limit.
- **An effect that cannot run counts as failed:** a remembered picture no longer in this browser, a preset the
  workspace no longer serves, or a browser that cannot run effects. The camera does not go out on arrival, and turning
  it on asks first. After a failure that kept the camera off or turned it off, turning it on without the effect asks
  first, until the participant agrees or chooses an effect again. An effect that fails on a camera already on leaves
  that camera as it was, with the toast, and changes nothing about what is remembered.
- **Blur strength** is a share of the frame's height, so a level looks the same at every resolution. Each level has a
  floor, since the library blurs a quarter-size copy and small radii would otherwise all look alike.
- **The mask is smoothed over time** by the library, so a still edge does not shimmer: each new mask is blended with
  the one before, keeping mostly the old one where the picture did not change. The library is patched (`.yarn/patches`)
  so that a large change in the mask itself also counts as movement; without it, the mask trails behind someone moving
  in front of anything close to their own colour. The patch goes once the library does this itself.
- **The participant's own pictures** are decoded, turned upright and scaled down in the browser, and kept in IndexedDB
  for their account, up to a fixed number of them, counting those still being prepared. They are never uploaded. A
  picture still being prepared is chosen once ready, unless another choice was made meanwhile. Adding another picture
  is such a choice: of several being prepared, the one added last is chosen. One that is ready while another effect is
  being put in place, as while a camera starts, is chosen right after: nothing under way waits for it. A picture the
  browser could not store stays usable until the page is closed and is gone on the next load.
- **The workspace serves the files** under `/video-conference/background-effects/`: the MediaPipe runtime from the
  installed `@mediapipe/tasks-vision`, the model and the preset pictures from `@rocket.chat/background-effects-assets`.
  `GET /api/v1/video-conference.backgroundEffects` names them, each as a path from the site's root; every URL carries
  its version (runtime version, model checksum, picture hash) and is cached for a year. The model is fetched at build
  time and checked against a pinned SHA-256. Nothing is fetched until an effect first starts, apart from that list and
  the preset thumbnails.
- **Where it cannot run** (no WebGL2, no `OffscreenCanvas`, hardware acceleration off), no effect is offered, and a
  remembered one stays remembered: the camera asks before going out without it.

## Data-channel messages

| Type | Reliable | Payload | Meaning |
| --- | --- | --- | --- |
| `hand` | yes | `{ raised, raisedAt, rebroadcast? }` | Raised hands. `rebroadcast` restates a hand for someone who arrived later; only new hands chime. |
| `reaction` | no | `{ emoji, reactionId? }` | Floating reactions: seen for 3s, kept for 3.5s on receivers. |
| `mute` | yes | `{ target }` | Asks one participant to mute. Only the target acts on it, by muting itself; nothing reaches into anyone's machine. |
| `ink` | yes | `{ op: 'draw', shape }`, `{ op: 'erase', id }` or `{ op: 'clear' }` | What a sharer did to the drawing over their own screen. See [Drawing on a shared screen](#drawing-on-a-shared-screen). |

Reactions rise from the call area with the sender's name, and raised hands are listed next to the participants button,
because a call can be larger than the tiles it shows.

Raised hands are a queue. The top bar names the front of it — "You" when that is the reader — and lists the whole line,
including hands whose tiles are not on screen. On the tiles that are, only the front of the queue gets a green plate:
anyone else in line gets a white one with their place in it, so whose turn is next reads at a glance however many hands
are up.

A sender's latest reaction also sits in the top-left corner of their own tile, opposite the microphone, for exactly as
long as it rises (`REACTION_VISIBLE_MS`) — not for the provider's longer `REACTION_TTL_MS`, which only bounds how long it
is kept. A newer reaction from the same person replaces it and starts the time over.

## Zoom and fullscreen on a shared screen

- **Zoom is the reader's own, and only a magnifier.** It enlarges the picture already received, up to four times;
  nothing is asked of whoever is sharing. The picture never leaves the viewer: it moves only as far as the picture
  itself overhangs, so the empty bands beside a screen of another shape than the viewer never come into reach. A
  share that takes the stage starts unzoomed, even one that was zoomed the last time it was there.
- **Every gesture has a button or a key.** Ctrl+wheel and trackpad pinches zoom around the pointer and dragging moves
  around; the zoom buttons and, with the screen focused, the arrow keys do the same. The zoom is announced once it
  settles, not at every step of a pinch or a run of wheel notches.
- **The zoom buttons are folded into a magnifier while the screen is unzoomed.** The magnifier zooms in a step, and
  the buttons stay unfolded for as long as the screen is zoomed, however it was zoomed, so the zoom level is in sight
  whenever it isn't 100%. Back at 100%, by the buttons or by resetting, they fold back. The buttons step by 25% up
  to 250% and by 50% past it, picking up from wherever a pinch or the wheel left the zoom.
- **Fullscreen shows the viewer, not the call**: the screen with its label and its controls. The keyboard stays inside
  it until fullscreen ends. The button is absent where the browser cannot show an element fullscreen, as on an iPhone.
  The screen's pin button is left out while it is fullscreen: what a pin rearranges, the rest of the stage, is out
  of sight.

## Who gets rung

| Room | Rings | Why |
| --- | --- | --- |
| Direct message (2 people) | yes | Rung when the caller arrives, not when the call is created. |
| Multi-person direct message | yes | Exactly the people meant. |
| Channel, team | **no** | An invitation to whoever is around, announced by the call message. |
| Added to a call in progress | yes, if asked | One add is capped at `RING_RECIPIENTS_LIMIT` people, so all of them can be rung. |

The preflight's **Ring participants** switch lets the caller decide, and is remembered.

## Known limitations

- The resolution picker restarts the camera with a capture preset, which is a hint to the camera rather than a cap on
  the encoder. Publish options would be the right tool.
- No e2e coverage for the native flow yet.
- Background effects segment on the page's main thread, tens of milliseconds per frame, and blur a quarter-size copy,
  so a 1080p background is blockier than a 360p one. In Firefox and Safari a hidden tab runs the effect at about one
  frame per second: the library's frame ticker needs a `blob:` worker, which the Content-Security-Policy refuses.
- While a shared screen is fullscreen, what the app mounts on the page rather than in the viewer — toasts, tooltips,
  modals — is not shown.
- A shared screen has no pinch to zoom on touch screens, nor on Safari's trackpad; the buttons zoom there.

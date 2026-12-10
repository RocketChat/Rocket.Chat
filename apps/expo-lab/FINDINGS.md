# Expo Lab Chat — Findings & Notes

Tracking gaps, decisions, and things to refactor later.

## Architecture decisions (duplicated from web, to revisit)

1. **Login via REST not DDP** — DDP `loginWithPassword` needs client-side SHA-256 digest of the password. REST `/v1/login` handles it server-side and also handles TOTP natively via `handleTwoFactorChallenge`. Web uses DDP login.

2. **`/v1/subscriptions.get` not `getAll`** — `getAll` not in rest-typings. `get` returns all open subscriptions, plus we call `/v1/rooms.get` for lastMessage preview.

3. **History endpoint picker by room type** — channels.history (c), groups.history (p), im.history (d). Omnichannel (l) falls back to channels.history. Web uses `loadHistory` server method via DDP.

4. **Stream date normalization** — DDP streams typed as `Date` but arrive as `{$date: number}` or ISO strings. `timeOf()` normalizer handles both. This is a known gap between types and runtime.

## SDK gaps for React Native

5. **`RestClient.upload()` uses XHR/DOM** — `XMLHttpRequest` for file upload with progress events. RN has `XMLHttpRequest` polyfill but it's not identical. Need fetch-based alternative or verify RN XHR works.

6. **WebSocket** — DDPSDK accepts `WebSocket` option. RN has global WebSocket, should work. Not verified under reconnection/background.

7. **Background/foreground lifecycle** — No AppState handling yet. SDK reconnects automatically but subscriptions may miss events while backgrounded.

## Missing from web parity

8. **Unread separator** — Web shows "X new messages" separator. Not implemented.
9. **Message edit/delete indicators** — Web shows (edited) label and strikethrough for deleted.
10. **File upload** — Need RN file picker + upload endpoint.
11. **Audio/video messages** — Expo has expo-audio/expo-video, components exist in fuselage native. Not wired.
12. **Notifications** — Need expo-notifications for push.
13. **Deep linking** — URL scheme to open specific room.
14. **i18n** — All strings hardcoded in English.
15. **Room info panel** — Description, topic, announcement, pinned messages.
16. **Starred messages** — Favorite messages.
17. **Mentions panel** — See all messages mentioning user.
18. **Custom emoji** — Server custom emoji not loaded.

## Component reuse findings

19. **Message components** — Using Fuselage Message/MessageBody/MessageContainer etc. from native builds. These work but are basic styled containers. The web Message has much richer sub-components (reactions, threads, toolbox).

20. **Markup (gazzodown)** — Works for basic markdown. Need to verify: mentions resolution, channel links, custom emoji rendering on native.

21. **Item component** — Could use Fuselage Item for room list rows instead of custom Pressable+View. Item has native implementation.

22. **InputBox** — Fuselage InputBox might not have native implementation. Using RN TextInput directly.

## Catalog branch bug

23. **`avatarSamples.ts` missing** — GalleryContent imports it but it was deleted when chat was split out of the catalog branch. Need to restore in parent branch `feat/expo-lab-catalog`.

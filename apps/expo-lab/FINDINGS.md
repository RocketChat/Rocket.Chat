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

## Phase 3 findings

24. **Icons package not pre-built in worktree** — `packages/icons/dist/` doesn't exist until `yarn workspace @rocket.chat/icons build` runs. ChatProvider imports `rocketchat.ttf` from there. Metro crashes with "Unable to resolve module" until built. Need to either: pre-build in CI, or bundle the font differently.

25. **`/v1/channels.autocomplete` not in rest-typings** — MentionAutocomplete uses `/v1/spotlight` with `#query` prefix as workaround for channel autocomplete. The typed endpoint doesn't exist.

26. **File upload uses `fetch()` not `RestClient.upload()`** — RestClient.upload() uses XHR with DOM patterns. RN `FormData.append` takes `{ uri, name, type }` descriptor cast through `unknown as Blob`. Works but is RN-specific.

27. **No upload progress indicator** — `fetch()` doesn't support progress events. Would need XHR or a streaming approach for progress bars.

28. **Thread composer has no attach button** — `onAttach` is optional on Composer, threads don't pass it. File upload only works in room view.

29. **Mention autocomplete has no debounce** — Fires request on every keystroke after `@`/`#` trigger. Stale responses are discarded but traffic is high.

30. **System message types are hardcoded** — Only covers uj/ul/au/ru/room_changed_*. Web has ~40 system message types. Unknown types show raw type name.

31. **Search results are not navigable** — Tapping a search result does nothing. Web jumps to the message in context.

32. **Room info only for c/p types** — DM rooms show avatar and name only, no bio or status. Would need `users.info` call for the other user.

33. **`ui-composer` is web-only** — `MessageComposer`, `MessageComposerToolbar` etc. use `Box`, `css-in-js`, `Palette` — no `.native.tsx` twins. Native composer duplicates the visual structure. For real reuse, `ui-composer` needs native support (Tamagui styled frames like fuselage Message components).

34. **Fuselage `Button` broken on native** — `onPress` doesn't fire on iOS. All chat screens replaced with RN `TouchableOpacity`. Fuselage Button needs a `.native.tsx` twin.

35. **RN fetch Response ≠ global Response** — `instanceof Response` fails in RN. RestClient's `handleTwoFactorChallenge` middleware unreliable on native. Login uses raw `fetch` instead.

36. **DDP date `{$date: number}` not normalized** — Stream payloads typed as `Date` arrive as `{$date: number}` objects. `new Date({$date: ...})` = Invalid Date. All DDP consumers need `toDate()` normalizer.

## Resolved findings

34. **~~Fuselage `Button` broken on native~~** — FIXED: Added `Button.native.tsx` using `PressTarget` + Tamagui styled frames with same design tokens. All chat screens now use Fuselage Button.

35. *(RN fetch Response polyfill — still active, login uses raw fetch bypass)*

36. **~~DDP date normalization~~** — FIXED: `toDate()`/`safeISO()` normalizers added. `previewOf` also fixed for missing `lastMessage.u`.

## Provider reuse progress

37. **`ServerProvider` for ui-contexts** — Native provider wraps DDPSDK to implement `ServerContextValue`. Enables `useEndpoint`, `useStream`, `useMethod`, `useUpload`, `useAbsoluteUrl` hooks from `@rocket.chat/ui-contexts` in shared components. Only `getStreamAll` is stubbed (no `onAnyStreamEvent` on DDPSDK).

38. **`UserProvider` for ui-contexts** — Provides `userId`, `user` (via `/v1/me`), `logout`, `onLogout`. Query functions (`querySubscription`, `queryRoom`, `queryPreference`, `querySubscriptions`) are stubs — they use mongodb `Filter` types which are web-only. Shared components using `useUserId`/`useUser`/`useLogout` work.

39. **`AvatarUrlContext` provided** — `getUserPathAvatar`, `getRoomPathAvatar` resolve to `serverUrl/avatar/...`. Enables shared Avatar components.

40. **Missing providers for full reuse** — `SettingsContext` (server settings), `AuthorizationContext` (permissions), `TranslationContext` (i18n), `RouterContext` (navigation), `ConnectionStatusContext`, `LayoutContext`. Each needs a native implementation wrapping DDPSDK or REST calls.

41. **`ui-contexts` UserContext imports mongodb** — `Filter`, `FindOptions`, `ObjectId` from `mongodb` package. Metro can resolve the types but runtime mongodb code would crash. Query stubs avoid this. Long-term: extract query types from mongodb dependency.

## Catalog branch bug

23. **`avatarSamples.ts` missing** — GalleryContent imports it but it was deleted when chat was split out of the catalog branch. Need to restore in parent branch `feat/expo-lab-catalog`.

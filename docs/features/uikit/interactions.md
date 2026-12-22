# Interactions

How a user action on a UiKit surface reaches the app, and how the app's answer changes the UI. Payload types are `UserInteraction` (client → app) and `ServerInteraction` (app → client) in [`packages/ui-kit/src/interactions/`](../../../packages/ui-kit/src/interactions).

## Round trip

```
element (useUiKitState)
  → surface UiKitContext.action          apps/meteor/client/uikit/hooks/use*ContextValue.ts
  → ActionManager.emitInteraction         apps/meteor/client/lib/ActionManager.ts
  → POST /api/apps/ui.interaction/:appId  apps/meteor/ee/server/api/apps/uikit.ts
  → app handler (apps-engine)             executeBlockActionHandler / executeViewSubmitHandler / ...
  ← ServerInteraction in the HTTP response
  → ActionManager.handleServerInteraction opens, updates or closes a view, or shows errors
```

## User interactions

| `type`            | Sent when                                                                                                                                   | App handler                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `blockAction`     | An interactive element fires (see below). `container` says whether it came from a `message` (`mid`, `rid`) or a `view` (`viewId`).          | `executeBlockActionHandler`                                        |
| `blockSuggestion` | The user types in an `external_select` or `multi_external_select`. `value` is the query. Needs the options back in the response; see below. | `executeBlockSuggestionHandler` (optional; defaults to no options) |
| `viewSubmit`      | The modal or contextual bar submit button is pressed. Carries the whole view plus `state`.                                                  | `executeViewSubmitHandler`                                         |
| `viewClosed`      | A modal, contextual bar or banner is closed. `isCleared` is `true` for the close (X) button, `false` for cancel.                            | `executeViewClosedHandler` (optional; defaults to success)         |
| `actionButton`    | An app action button is clicked: message box, message menu, room toolbar or user dropdown. Not tied to blocks.                              | `executeActionButtonHandler`                                       |

### When an element sends `blockAction`

Decided in [`useUiKitState`](../../../packages/fuselage-ui-kit/src/hooks/useUiKitState.ts):

- **Elements in `actions` or as a `section` accessory** send on every change and show a loading state.
- **Elements inside an `input` block** only update local state; their values travel with `viewSubmit`. Two exceptions:
  - `dispatchActionConfig: ['on_item_selected']` makes the element send on selection.
  - `dispatchActionConfig: ['on_character_entered']` on `plain_text_input` sends on typing, without a loading state so the field keeps focus. Modal and contextual bar debounce it by 700 ms; message and banner do not.
  - `dispatchActionConfig: ['on_enter_pressed']` sends the current value when the user presses Enter, on `plain_text_input` (single line only; in a multiline input Enter inserts a newline), `number_input`, `email_text_input`, `url_text_input` and `rich_text_input` (Shift+Enter inserts a newline). Pressing Enter does not submit the view. Without it Enter does what it always did.

### Confirmation dialogs

An element that carries `confirm` (every `Actionable` element) does not send `blockAction` straight away. [`useUiKitState`](../../../packages/fuselage-ui-kit/src/hooks/useUiKitState.ts) first opens a dialog with `title`, `text`, the `confirm` and `deny` labels, and `style` on the confirm button; the action is sent only if the user confirms, and denying or dismissing does nothing. The dialog is mounted on its own root in `document.body`, so it stacks above an open modal and leaves it open. Elements that only update local state inside an `input` block never ask. The Livechat renderer does not honour `confirm`.

### Options for external selects

`external_select` and `multi_external_select` ask the app for their options while the user types. The client waits 300 ms after the last keystroke, then sends `blockSuggestion` only once the query has at least `min_query_length` characters (3 by default). The request carries `actionId`, `blockId`, `appId`, `value` (the query) and a `container` (`view` with `viewId`, or `message` with `mid` and `rid`).

Unlike the other interactions, the response is not a `ServerInteraction`: it is `{ options?: Option[], option_groups?: OptionGroup[] }`, and the client does not pass it to `handleServerInteraction`. In apps-engine, build it with `UIKitBlockSuggestionInteractionContext.getInteractionResponder().optionsResponse(...)`. Option groups are shown as a flat list. The client gives up after 3 seconds and shows no options. A suggestion request has no `triggerId` lifecycle and shows no busy state. Only modals, contextual bars and messages can ask; a banner or a surface without a `suggest` function shows no options.

Once the user picks an option, the element behaves like any other select: its value is the option's `value`, sent as `blockAction` or with `viewSubmit` as usual.

### View state

`state` in `viewSubmit` and `viewClosed` is `{ [blockId]: { [actionId]: value } }`. It starts from the initial values in the layout, and every element change updates it. When the app updates the view (`modal.update`, `contextual_bar.update`, `banner.update`), an element whose `actionId` stays keeps its value, even if the app changed its initial value; a new element starts from its initial value; a removed one leaves the state. An element whose block has no `blockId` goes under the `blockId` of the nearest container or layout block holding it. An element with no `blockId` either way is left out until the user changes it; from then on it is sent under `default`, as `state.default[actionId]`. If an update moves a kept element into a block with no `blockId` either way, its value stays under the `blockId` it had.

### Files in views

A `file_input` uploads each file when the user picks it, through `rooms.media/:rid`, as a temporary file of the room the view was opened from (the open room for a modal, the room of the contextual bar). The element keeps the file IDs in the view state, and the surface keeps the submit disabled while an upload is in flight.

On `viewSubmit` the server confirms the files named by the `file_input` values of the view state that belong to the submitting user (`Uploads.confirmTemporaryFile`), so they stop expiring. Ids of files owned by someone else are ignored, and no more ids than the element's `max_files` are read. The app then reads each file with `IUploadRead.getById` / `getBufferById`; the apps-engine needs no change. Files of a view that is never submitted stay temporary and are removed by the temporary-uploads cron. Core apps (`UiKitCoreApp`) do not confirm files.

## Server interactions

The app returns one of these from its handler, usually built with `UIKitInteractionResponder` in apps-engine. The server passes the result through, except for the changes in the table below, [View lifecycle](#view-lifecycle) and [Validation](#validation).

| `type`                                           | Client effect                                                                                                                                                                                                                             |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modal.open`                                     | Opens a modal, closing the app's other open modals.                                                                                                                                                                                       |
| `modal.push`                                     | Opens a modal on top of the app's open ones. An app keeps at most 3 stacked; beyond that the top one is replaced.                                                                                                                         |
| `modal.clear`                                    | Closes every modal of the app.                                                                                                                                                                                                            |
| `modal.update`                                   | Replaces the open modal's view (matched by `view.id`).                                                                                                                                                                                    |
| `modal.close`                                    | Closes the modal named by `view.id` (what apps-engine sends) or `viewId` (what core apps send). With neither, a block action's response closes the modal the action came from (the server fills `viewId`), and otherwise nothing happens. |
| `banner.open`                                    | Opens a banner. The view fields are spread at the top level of the payload instead of under `view`.                                                                                                                                       |
| `banner.update` / `banner.close`                 | Replaces or disposes the banner (matched by `viewId`).                                                                                                                                                                                    |
| `contextual_bar.open`                            | Stores the view and navigates the room to `tab=app&context=<view.id>`.                                                                                                                                                                    |
| `contextual_bar.update` / `contextual_bar.close` | Replaces or disposes the contextual bar.                                                                                                                                                                                                  |
| `errors`                                         | Marks fields as invalid. `errors` maps `actionId` to a message. **Only modals display them**; the contextual bar and banner contexts do not pass errors down to their elements.                                                           |
| `composer.insert` / `composer.quote`             | Fills the composer of the room (or thread) the user interacted in. See [Composer interactions](#composer-interactions).                                                                                                                  |

After a `viewSubmit`, the view is disposed unless the response is `errors`, `modal.update`, `modal.push` or `contextual_bar.update`. After a `viewClosed`, it is disposed unless the response is `errors`.

## Composer interactions

`composer.insert` and `composer.quote` let an app answer a click by filling the composer. The user reviews and sends; nothing is sent for them.

- `composer.insert` carries `text` and an optional `mode`: `replace` (the default) sets the composer text, `append` adds the text at the end of what is there.
- `composer.quote` carries `mid` and quotes that message, as the Quote action does.

Both carry `rid` and may carry `tmid`. They are valid only as the direct answer to an interaction of the user: an app cannot push them with `UIController` (the `uiInteraction` bridge drops them and logs a warning), because nothing then says which room is meant.

The client applies them only to the composer of that room, and without `tmid` only to the main composer of the room, never to a thread's; with `tmid`, only to that thread's. If no such composer is on screen, or the user is editing a message in it, nothing happens, and the client does not navigate to the room. Like the other responses, they apply only to the app that got the trigger ID (`appId` must match). The livechat widget ignores them.

The server answers `{}` instead of the response, and logs a warning, unless all of these hold (`isComposerInteractionAllowed`, run for core apps and Apps-Engine apps alike on `blockAction`, `viewSubmit`, `viewClosed` and `actionButton` answers):

- the payload is valid and there is a logged-in user (not a visitor) who can access the room;
- `rid` is the room of the interaction the app is answering (the `rid` of the request, or the room of its `mid`; a modal sends the room it was opened in on every interaction, even after the user opens another room, so apps get `room` on modal block actions, submits and closes);
- `tmid` is the thread of the interaction when it says which (a message block action or an action button), and otherwise absent or a thread of that room;
- for `composer.quote`, `mid` is a message of that room.

Core apps get the same context in their payloads: `room` on block actions, submits and closes, and `tmid` on block actions from a thread. Apps-Engine apps get `room` and `threadId` the same way, and `triggerId` on closes.

`UIKitInteractionResponder` has `composerInsertResponse({ text, mode? })` and `composerQuoteResponse({ messageId })`. They take the room, and the thread when the interaction came from a message of one, from the interaction; with no room they answer `{ success: false }`, which the client ignores. An app built with an Apps-Engine that has these methods needs a server that supports the interactions; an older server does not recognize them and the click does nothing.

## View lifecycle

Apps drive multi-step forms by answering a `viewSubmit` with `modal.push` (the next step on top, the previous one stays under it) or `modal.update`, and by finishing with `modal.clear` or `modal.close`. Closing or cancelling a pushed view returns the user to the one below.

`UIKitInteractionResponder` has `pushModalViewResponse(view)`, `clearModalViewsResponse()` and `closeModalViewResponse(viewId?)`; `UIController` has `pushModalView`, `closeModalView` and `clearModalViews` for the same effects outside a response.

Per view, set by the app:

- `private_metadata`, `callback_id` and `external_id` ride on the view. The server keeps the app's copy of each view (`UiKitViews`), and `viewSubmit` and `viewClosed` hand the app that copy with only the `state` taken from the client, so `private_metadata` always comes back as the app set it. A value the client adds is dropped.
- Modals, contextual bars and banners opened for a logged-in user are recorded. A submit or close for such a view with no record (a record expires after 24 hours) is refused and the app is not called; a refused submit is a 400, and a refused close answers 200 so the client disposes the view. A `viewSubmit` whose update is dropped (stale `hash`, unknown `external_id` or a failed save) answers 409, and the client keeps the view open with an error toast. Views opened for a Livechat visitor are not recorded: the app receives the visitor's copy.
- For a view opened for a logged-in user, `private_metadata` never reaches the client: the server removes it from every view it sends. A visitor's view keeps `private_metadata`.
- `external_id` lets `updateSurfaceView` (or a `modal.update` response) address a view without its `id`: the server finds the user's view with that `external_id` and rewrites the update to its `id`. An update naming an unknown `external_id` is dropped.
- `hash` is a random string the server sets on every save and returns in the view. An update that carries a `hash` different from the saved one is stale and is dropped, so a slow handler cannot overwrite a newer view. Updates without a `hash` always apply.
- `submit_disabled` disables the submit button.
- `notifyOnClose` (default `true` when absent) decides whether closing the view sends `viewClosed`. `clearOnClose` makes closing a modal close all of the app's modals. The contextual bar honors `notifyOnClose` only.

`viewClosed` carries the `triggerId` of the close, so the app may answer with `modal.open` or `modal.push`.

## Trigger IDs

Each `emitInteraction` creates a `triggerId` that the client remembers for 5 seconds. `handleServerInteraction` ignores any interaction whose `triggerId` the client did not issue or that has expired. If the request itself takes longer than 5 seconds, the client shows a timeout toast and disposes the view.

## Views pushed by the app

Apps can also open or update views outside an HTTP response, through `UIController` (`openSurfaceView`, `updateSurfaceView`, `setViewError`). The host broadcasts `notify.uiInteraction`, which reaches the user's clients on the `notify-user` stream as `<uid>/uiInteraction`. [`useAppUiKitInteraction`](../../../apps/meteor/client/hooks/useAppUiKitInteraction.ts) hands the interaction to `handleServerInteraction`.

The same trigger ID check applies. A pushed view is shown only when it carries a `triggerId` the client issued in the last 5 seconds, so in practice apps push views in reaction to a recent interaction and cannot open one unprompted.

## Livechat

The Livechat widget sends its interactions to the same endpoint, authenticated with the `x-visitor-token` header. On the server a request with a visitor becomes the `IUIKitLivechatInteractionHandler` event instead of `IUIKitInteractionHandler`:

| Type          | App method                          | Context                                     |
| ------------- | ----------------------------------- | ------------------------------------------- |
| `blockAction` | `executeLivechatBlockActionHandler` | `UIKitLivechatBlockInteractionContext`      |
| `viewSubmit`  | `executeLivechatViewSubmitHandler`  | `UIKitLivechatViewSubmitInteractionContext` |
| `viewClosed`  | `executeLivechatViewClosedHandler`  | `UIKitLivechatViewCloseInteractionContext`  |

The widget applies the response: `modal.open` and `modal.update` draw a modal, `modal.close` closes it, and `errors` marks the inputs named by `actionId`. Other response types are ignored. The same trigger ID check as for users applies, so a modal opens only as the answer to an interaction the widget sent in the last 5 seconds.

Inside a modal the widget follows the [view state](#view-state) rules: elements in an `input` block only update the state that travels with `viewSubmit`, and elements in `actions` or as a `section` accessory send `blockAction` with `container.type` set to `view`. After `viewSubmit` the modal is disposed unless the response is `errors` or `modal.update`; after `viewClosed` it always is.

Differences from the web client:

- The server does not record the views apps open for a visitor, so `viewSubmit` and `viewClosed` carry the view as the widget holds it.
- `viewSubmit` and `viewClosed` do not carry `rid`; `room` is empty in the app handlers.
- When the app updates the modal, an input the visitor hasn't changed takes its new initial value, and a changed value is kept only while both its `blockId` and its `actionId` stay.
- Only `input` blocks with their own `blockId` are in the state of `viewSubmit` and `viewClosed`, and no `blockId` is taken from a container. Each change to an input without one is sent as `blockAction` instead.
- Apps cannot push views to a visitor outside an interaction response. `UIController` needs a user, and no `uiInteraction` stream exists for visitors.

## Validation

Payloads are not validated per type: user interactions reach the server as sent, and app responses reach the client with only the changes listed in [Server interactions](#server-interactions), [View lifecycle](#view-lifecycle) and this section. Only the blocks apps send are checked, by `validateLayoutBlocks` in `@rocket.chat/ui-kit` (a zod validator for `LayoutBlock[]` plus the [size limits](reference.md#size-limits)). The server runs it in `reportInvalidBlocks` for `sendMessage`, `updateMessage`, the `ui.interaction` endpoint response and views pushed through the `uiInteraction` bridge.

What happens to invalid blocks depends on the admin setting `UiKit_Reject_Invalid_Blocks` (Apps section, default off):

| Path                                  | Off                                          | On                                                                                     |
| ------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------- |
| Message sent or updated               | Logged as a warning (`UiKit`), message saved | `error-invalid-blocks` is thrown with the first three errors; the message is not saved |
| `ui.interaction` response with a view | Logged, view sent to the client              | Logged; the response is replaced with `{}`, so the user sees nothing new               |
| View pushed by the app                | Logged, view broadcast                       | Logged; the view is not recorded or broadcast                                          |

Rendering never checks the limits. Blocks that exceed them still render when the setting is off.

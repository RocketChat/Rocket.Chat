# What's changed in Apps-Engine

A contributor-focused summary of API and structural changes in `@rocket.chat/apps-engine` (versions `1.56.0`–`1.69.0-rc.0`), separating **breaking/structural changes**, **new APIs**, and **deprecations** from the raw entries in [packages/apps-engine/CHANGELOG.md](../packages/apps-engine/CHANGELOG.md).

## Where to check for changes

- **Published releases:** [packages/apps-engine/CHANGELOG.md](../packages/apps-engine/CHANGELOG.md) has the full per-PR changelog.
- **Unreleased changes on `develop`:** Check `.changeset/` for pending changesets touching `@rocket.chat/apps-engine`, or run from any directory:

  ```sh
  git log --oneline origin/develop -- :/packages/apps-engine
  ```

  Commits newer than the latest `Release ...` commit (which updates `packages/apps-engine/CHANGELOG.md`) are unreleased on `develop`.

- **Server/runtime architecture:** Since `1.63.0`, `@rocket.chat/apps-engine` only exposes its public `definition/` API. Since `1.69.0-rc.0`, `import` from `definition/*` resolves to ESM entries under `esm/`, while `require` continues to resolve the CommonJS files under `definition/`. Server-side app management and the Deno runtime live in the private `@rocket.chat/apps` package — see [docs/apps-engine-migration.md](./apps-engine-migration.md).

---

## Summary by version

### `1.69.0-rc.0`

- **Breaking / structural:**
  - ([#43624](https://github.com/RocketChat/Rocket.Chat/pull/43624)) Package now declares an `exports` map that only exposes `./definition/*` and `./package.json`. Deep imports outside `definition/` are blocked.
- **New APIs & features:**
  - ([#43624](https://github.com/RocketChat/Rocket.Chat/pull/43624)) Adds ESM entry points under `esm/` alongside CommonJS (`definition/`), re-exporting the same classes so `instanceof` checks work across both module formats.
  - ([#43647](https://github.com/RocketChat/Rocket.Chat/pull/43647)) Adds `threadId` to `IUploadDescriptor` so apps can upload files directly into threads.
  - ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Adds `external_select` and `multi_external_select` UiKit elements backed by `executeBlockSuggestionHandler` (`blockSuggestion` interactions).
  - ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Expands Livechat widget UiKit support (`callout`, `header`, `markdown`, `preview`, `table`, `video`, `context_actions`, `multi_static_select`) and modal support (`modal.open`, `modal.push`, `modal.clear`, `modal.update`, `modal.close`, `errors`, plus `executeLivechatViewSubmitHandler` and `executeLivechatViewClosedHandler`).
  - ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Adds `on_enter_pressed` to `dispatchActionConfig`, and supports stacked UiKit modals (up to 3), `private_metadata`, `callback_id`, `external_id`, `submit_disabled`, view `hash` checks, `notifyOnClose`, `clearOnClose`, and `triggerId` on `viewClosed`.

### `1.68.0`

- **New APIs & features:**
  - ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Adds the `abac.write` app permission so apps with room write access can create ABAC-managed private rooms and teams.

### `1.67.0`

- **New APIs & features:**
  - ([#41681](https://github.com/RocketChat/Rocket.Chat/pull/41681)) Adds media call lifecycle events via `IMediaCallHandler` (observe call start/answer/end, block a call, or modify requested features before creation).
  - ([#42229](https://github.com/RocketChat/Rocket.Chat/pull/42229)) Adds `read.getCallHistoryReader()` (`getById`, `getByCallId`, `search`) behind the `media-call.history` permission.

### `1.66.0`

- **New APIs & features:**
  - ([#41765](https://github.com/RocketChat/Rocket.Chat/pull/41765)) Action button filters `when.hasOneRole` and `when.hasAllRoles` now accept role names.

### `1.65.1`

- **Behavior fixes:**
  - ([#41304](https://github.com/RocketChat/Rocket.Chat/pull/41304)) Fixes the `FederationLookup` type assigned to `IUser` in apps.

### `1.64.1`

- **Behavior fixes:**
  - ([#41308](https://github.com/RocketChat/Rocket.Chat/pull/41308)) Backports the `FederationLookup` type fix for `IUser` from `#41304`.

### `1.64.0`

- **New APIs & features:**
  - ([#40791](https://github.com/RocketChat/Rocket.Chat/pull/40791)) Exposes `isFederated` and `federation` fields on room and user objects in apps.

### `1.63.0`

- **Breaking / structural:**
  - ([#40343](https://github.com/RocketChat/Rocket.Chat/pull/40343)) Removes server-side management, client host, and Deno runtime files from `@rocket.chat/apps-engine`, narrowing the package to public `definition/` types only.
- **New APIs & features:**
  - ([#40463](https://github.com/RocketChat/Rocket.Chat/pull/40463)) Allows apps with the required permission to read a room's ABAC attributes.
  - ([#40604](https://github.com/RocketChat/Rocket.Chat/pull/40604)) Adds support for fetching a user by SIP extension.

### `1.62.0`

- **New APIs & features:**
  - ([#39535](https://github.com/RocketChat/Rocket.Chat/pull/39535)) Adds `externalIds` to Livechat visitors for external platform identification.
  - ([#40093](https://github.com/RocketChat/Rocket.Chat/pull/40093)) Adds API endpoints for loading a user's current voice call state.
- **Behavior fixes:**
  - ([#39883](https://github.com/RocketChat/Rocket.Chat/pull/39883)) Ensures `MessageUpdater` is available to apps at runtime.

### `1.61.0`

- **Breaking / structural:**
  - ([#39268](https://github.com/RocketChat/Rocket.Chat/pull/39268)) Removes deprecated UiKit APIs.

### `1.60.0`

- **New APIs & features:**
  - ([#38099](https://github.com/RocketChat/Rocket.Chat/pull/38099)) Adds file metadata for messages containing multiple files.
- **Behavior fixes:**
  - ([#38513](https://github.com/RocketChat/Rocket.Chat/pull/38513)) Fixes routing for app-defined API endpoints using dynamic path parameters (e.g. `:param`).
  - ([#38374](https://github.com/RocketChat/Rocket.Chat/pull/38374)) Preserves app logs across nested requests.

### `1.59.1`

- **Behavior fixes:**
  - ([#38068](https://github.com/RocketChat/Rocket.Chat/pull/38068)) Fixes memory usage spike during `IPreFileUpload`.

### `1.59.0`

- **Breaking / structural:**
  - ([#37672](https://github.com/RocketChat/Rocket.Chat/pull/37672)) Removes deprecated VoIP from Omnichannel.
- **New APIs & features:**
  - ([#37719](https://github.com/RocketChat/Rocket.Chat/pull/37719)) Adds support for retrieving multiple rooms from the database.
  - ([#37091](https://github.com/RocketChat/Rocket.Chat/pull/37091)) Adds Attribute-Based Access Control (ABAC) support for private channels and teams.

### `1.58.0`

- **New APIs & features:**
  - ([#37547](https://github.com/RocketChat/Rocket.Chat/pull/37547)) Graduates `UserRead.getUserRoomIds` from the experimental bridge to the stable user bridge.
- **Behavior fixes:**
  - ([#37167](https://github.com/RocketChat/Rocket.Chat/pull/37167)) Stops persisting intermediate app status transitions so apps restore to their expected status on restart.
  - ([#37380](https://github.com/RocketChat/Rocket.Chat/pull/37380)) Populates the user `bio` field for apps.

### `1.57.0`

- **New APIs & features:**
  - ([#37057](https://github.com/RocketChat/Rocket.Chat/pull/37057)) Adds an experimental API to retrieve the IDs of rooms a user is a member of (later graduated in `1.58.0`).
- **Behavior fixes:**
  - ([#36990](https://github.com/RocketChat/Rocket.Chat/pull/36990)) Updates app update strategies to prevent unwanted database changes.

### `1.56.0`

- **New APIs & features:**
  - ([#36207](https://github.com/RocketChat/Rocket.Chat/pull/36207)) Adds Omnichannel Outbound Message support.
- **Behavior fixes:**
  - ([#36967](https://github.com/RocketChat/Rocket.Chat/pull/36967)) Fixes `node:` specifier imports for Node built-in modules in apps.

---

## Ongoing deprecations

- **`BlockBuilder` and `I*Block` interfaces (`definition/uikit/blocks`):** Deprecated in favor of `LayoutBlock` objects from `@rocket.chat/ui-kit`.

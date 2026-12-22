# @rocket.chat/media-signaling

## 1.5.0

### Minor Changes

- ([#43538](https://github.com/RocketChat/Rocket.Chat/pull/43538)) Declares itself an ES module. `dist` already held ES module syntax, but the package didn't say so, so Node.js could only load it by detecting the syntax. It now sets `"type": "module"` and declares an `exports` map, so deep imports into `dist` no longer resolve. CommonJS consumers need a Node.js version that can `require()` ES modules (20.19 or 22.12 and later).

### Patch Changes

- <details><summary>Updated dependencies [9971f492da4960edce747fa9feb07c7fc332dbac]:</summary>
  - @rocket.chat/emitter@0.34.0

  </details>

## 1.5.0-rc.0

### Minor Changes

- ([#43538](https://github.com/RocketChat/Rocket.Chat/pull/43538)) Declares itself an ES module. `dist` already held ES module syntax, but the package didn't say so, so Node.js could only load it by detecting the syntax. It now sets `"type": "module"` and declares an `exports` map, so deep imports into `dist` no longer resolve. CommonJS consumers need a Node.js version that can `require()` ES modules (20.19 or 22.12 and later).

### Patch Changes

- <details><summary>Updated dependencies [9971f492da4960edce747fa9feb07c7fc332dbac]:</summary>
  - @rocket.chat/emitter@0.34.0-rc.0

  </details>

## 1.4.0

### Minor Changes

- ([#42744](https://github.com/RocketChat/Rocket.Chat/pull/42744)) Adds a private **TURN servers** setting for voice calls. TURN servers and their credentials configured there are only handed to users on a call, instead of being readable by anyone through the public ICE servers setting. Each server can use fixed credentials or a shared secret, in which case the workspace issues each user time-limited credentials for every call and the secret never leaves the server (TURN REST API, as supported by coturn's `use-auth-secret`).

- ([#41224](https://github.com/RocketChat/Rocket.Chat/pull/41224)) External calls will now only play the ringing sound effect once the call has been sent out from the server

### Patch Changes

- <details><summary>Updated dependencies [dd082311778ac467d36a72589bc675f1ab2b2cbe]:</summary>
  - @rocket.chat/emitter@0.33.1

  </details>

## 1.4.0-rc.0

### Minor Changes

- ([#42744](https://github.com/RocketChat/Rocket.Chat/pull/42744)) Adds a private **TURN servers** setting for voice calls. TURN servers and their credentials configured there are only handed to users on a call, instead of being readable by anyone through the public ICE servers setting. Each server can use fixed credentials or a shared secret, in which case the workspace issues each user time-limited credentials for every call and the secret never leaves the server (TURN REST API, as supported by coturn's `use-auth-secret`).

- ([#41224](https://github.com/RocketChat/Rocket.Chat/pull/41224)) External calls will now only play the ringing sound effect once the call has been sent out from the server

### Patch Changes

- <details><summary>Updated dependencies [dd082311778ac467d36a72589bc675f1ab2b2cbe]:</summary>
  - @rocket.chat/emitter@0.33.1-rc.0

  </details>

## 1.3.0

### Minor Changes

- ([#41964](https://github.com/RocketChat/Rocket.Chat/pull/41964)) Improves the logic of when the Busy Tone should be played after a call ends

- ([#41681](https://github.com/RocketChat/Rocket.Chat/pull/41681)) Adds media call lifecycle events to the Apps-Engine: an app implementing the new `IMediaCallHandler` interface can now observe calls starting, being answered and ending, and can block a call or change the features it was requested with before it is created

## 1.3.0-rc.0

### Minor Changes

- ([#41964](https://github.com/RocketChat/Rocket.Chat/pull/41964)) Improves the logic of when the Busy Tone should be played after a call ends

- ([#41681](https://github.com/RocketChat/Rocket.Chat/pull/41681)) Adds media call lifecycle events to the Apps-Engine: an app implementing the new `IMediaCallHandler` interface can now observe calls starting, being answered and ending, and can block a call or change the features it was requested with before it is created

## 1.2.0

### Minor Changes

- ([#41416](https://github.com/RocketChat/Rocket.Chat/pull/41416)) Removes voice calling microphone requirement for starting a successful call, allowing users to join as "listen-only".

## 1.2.0-rc.0

### Minor Changes

- ([#41416](https://github.com/RocketChat/Rocket.Chat/pull/41416)) Removes voice calling microphone requirement for starting a successful call, allowing users to join as "listen-only".

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/emitter@0.33.0

  </details>

## 1.1.0

### Minor Changes

- ([#40422](https://github.com/RocketChat/Rocket.Chat/pull/40422)) Fixes a soft lock issue where the call negotiation doesn't proceed if the call is accepted while still being initialized

### Patch Changes

- ([#41044](https://github.com/RocketChat/Rocket.Chat/pull/41044)) Fixes an issue where voice calls could fail if the user navigated between rooms during the initial connection

## 1.1.0-rc.1

### Patch Changes

- ([#41044](https://github.com/RocketChat/Rocket.Chat/pull/41044)) Fixes an issue where voice calls could fail if the user navigated between rooms during the initial connection

## 1.1.0-rc.0

### Minor Changes

- ([#40422](https://github.com/RocketChat/Rocket.Chat/pull/40422)) Fixes a soft lock issue where the call negotiation doesn't proceed if the call is accepted while still being initialized

## 1.0.0

### Major Changes

- ([#37161](https://github.com/RocketChat/Rocket.Chat/pull/37161)) Publishes the media signaling package to npm

### Minor Changes

- ([#40141](https://github.com/RocketChat/Rocket.Chat/pull/40141)) Adds a new REST endpoint to accept or reject media calls without an active media session

- ([#40093](https://github.com/RocketChat/Rocket.Chat/pull/40093)) Adds new API endpoints to load the user's current voice call state from the server

## 1.0.0-rc.1

### Major Changes

- ([#37161](https://github.com/RocketChat/Rocket.Chat/pull/37161)) Publishes the media signaling package to npm

## 0.3.0-rc.0

### Minor Changes

- ([#40141](https://github.com/RocketChat/Rocket.Chat/pull/40141)) Adds a new REST endpoint to accept or reject media calls without an active media session

- ([#40093](https://github.com/RocketChat/Rocket.Chat/pull/40093)) Adds new API endpoints to load the user's current voice call state from the server

## 0.2.0

### Minor Changes

- ([#37922](https://github.com/RocketChat/Rocket.Chat/pull/37922)) Introduces native screen sharing for internal voice calls. This feature is currently in beta and can be disabled through admin settings.

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

## 0.2.0-rc.0

### Minor Changes

- ([#37922](https://github.com/RocketChat/Rocket.Chat/pull/37922)) Introduces native screen sharing for internal voice calls. This feature is currently in beta and can be disabled through admin settings.

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

## 0.1.1

### Patch Changes

- ([#37816](https://github.com/RocketChat/Rocket.Chat/pull/37816)) Fixes an issue where the client would play the Call Ended sound effect when the user started calling someone on a different session

- ([#38025](https://github.com/RocketChat/Rocket.Chat/pull/38025)) Adds a timeout to ensure transferred calls stop ringing if there's no response from the final user

## 0.1.1-rc.1

### Patch Changes

- ([#38025](https://github.com/RocketChat/Rocket.Chat/pull/38025)) Adds a timeout to ensure transferred calls stop ringing if there's no response from the final user

## 0.1.1-rc.0

### Patch Changes

- ([#37816](https://github.com/RocketChat/Rocket.Chat/pull/37816)) Fixes an issue where the client would play the Call Ended sound effect when the user started calling someone on a different session

## 0.1.0

### Minor Changes

- ([#37386](https://github.com/RocketChat/Rocket.Chat/pull/37386)) Fixes an error where Voice Calls could fail to negotiate webrtc params if both clients requested a renegotiation at the same time

## 0.1.0-rc.0

### Minor Changes

- ([#37386](https://github.com/RocketChat/Rocket.Chat/pull/37386)) Fixes an error where Voice Calls could fail to negotiate webrtc params if both clients requested a renegotiation at the same time

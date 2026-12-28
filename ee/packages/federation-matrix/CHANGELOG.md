# @rocket.chat/federation-matrix

## 0.5.0-rc.0

### Minor Changes

- ([#42724](https://github.com/RocketChat/Rocket.Chat/pull/42724)) Adds native video calls in Matrix-federated rooms: with `Federation_Service_MatrixRTC_Enabled` on, members of every homeserver in the room join the same call, each publishing on their own server's LiveKit, and Rocket.Chat and Element Call users see and hear each other, including raised hands and reactions

### Patch Changes

- ([#44493](https://github.com/RocketChat/Rocket.Chat/pull/44493)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.9, `i18next` to 26.4.7, `react-i18next` to 17.0.21, `zod` to 4.6.7, `cookie` to 2.0.2, `ws` to 8.23.2, `hono` to 4.13.26 and `@hono/node-server` to 2.1.11, `sanitize-html` to 2.18.2, `sharp` to 0.35.6, `isolated-vm` to 7.0.3, `react-virtuoso` to 4.18.26, `@livekit/components-react` to 2.9.26 and `google-libphonenumber` to 3.2.49, plus build and test tooling (Storybook 10.6.10, Babel 7.29.19, Vite 8.2.6, turbo 2.11.14, and the `@types/*` packages). The local `zod` and `cookie` patches are carried over to the new versions. Also bumps `dompurify` to 3.5.1, which fixes the `SAFE_FOR_TEMPLATES` bypass GHSA-hrxw-jjj6-2g2j; Rocket.Chat does not use that option. No behavior changes are expected.

- <details><summary>Updated dependencies [066790ffb8e5bef4b5d04280411056a52c3af1f9, 40cac0206778fe60a356714d17a154d64ec5b94e, 40cac0206778fe60a356714d17a154d64ec5b94e, 6c5a39f8653ab7103b67b890b119199697a84cb7, 5ce096236dc797e68367d426f381c7ed44a64d5d, 2827cd1eaffbb599345eb6c86221e23426aa9feb, 252b9da97dfcb86847cfc89979082fa1859cd4aa, 746fc6fe81a3e3654fac431b15871b41ce9b179c, 58815c925c28e14d63c570151e12472053ac8339, 82f01ad1a303a877af8a0cb932479231edc42485, 65872262bb2e868a9bdfe522d01e6774b4cca308, 10f0d269e6706274a21650d21cddbaad822c44b6, 54acc30540137cabee6079ae7b19e856e44f796e, 245ac5d154089859e2b1e890b10e2a07a3e007ff, 0d2f4e862843560b353490231c33fe800e1cd711, 53b3ca5518129a26df0f1e8ab96e058ae7a32779, d24d8e4a58ae65cc7362ffdb83596657a9aa352b, 94ecba685551918b25379bd883f0aeaaf7f61c06, fbac094870e9b11e2806a7354b0496870a04260a, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, b29f22ee7706e1296f86cd064bcc31098893d44d, ba1d9c409e0cdbcf538b7cc58ccf973ea3b0bbf9, 21c641fc23169830ff923a19268b1d896208a46d, 4d7af265bca4f32696003fce30f361e85ddc84c0]:</summary>
  - @rocket.chat/core-typings@9.2.0-rc.0
  - @rocket.chat/rest-typings@9.2.0-rc.0
  - @rocket.chat/http-router@7.10.0-rc.0
  - @rocket.chat/models@3.2.0-rc.0
  - @rocket.chat/network-broker@0.2.43-rc.0
  - @rocket.chat/core-services@1.2.0-rc.0
  - @rocket.chat/license@1.2.4-rc.0

  </details>

## 0.4.0

### Minor Changes

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Supports federated rooms on Matrix room version 12: invites to version 12 rooms and DMs created on other homeservers reach Rocket.Chat users, who can accept them and exchange messages as in rooms on earlier versions. Rooms joined from an invite sent by a user on a different server than the one that created the room now show the creating server after the room name, as they already did once the room was renamed.

### Patch Changes

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Rejects incoming federated events over the Matrix limits (more than 20 `prev_events`, more than 10 `auth_events`, or larger than 64 KiB) before validating them, so oversized events are cheap to refuse and no longer produce unbounded log lines

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Fixes rooms joined from a federated invite showing up as a DM named after the inviter instead of under the room's name, when the inviting homeserver (such as tuwunel) sends the invite without `unsigned` data

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Fixes messages sent to a federated room failing for good with "Unable to process event, we don't have complete state yet" after joining it, when the remote server delivered the join while the room's history was still being fetched

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Fixes federated events, such as a remote user joining, being permanently rejected when they arrive before the events that authorize them; the missing events are now fetched from the sending server and the event is processed once they are stored

- ([#43657](https://github.com/RocketChat/Rocket.Chat/pull/43657)) Fixes federated invites failing when the inviting server sends a room join rule without a value; such rooms are now treated as invite-only

- <details><summary>Updated dependencies [9a6c98b451d84dd15d9cf7b628641b7bbb5924d1, 9971f492da4960edce747fa9feb07c7fc332dbac, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 1cb836204af9f9e59b64db1dba9df53836e927a0, 46cba6391140d334aecbe764a0fc3341feb27ce9, 17b9f5a0a07f83c42e4b198c38a6bf2fc9d5589e, e6ba4ca30f3b4352101f0aa35960c1d106363a55, 25a232e58bd49fa2cbad86f13a8e935c0a703170, fe0c8f942f64643988f6f0a089c4402fcdb5a55b, c5122522318b69d930199043b89ce2aadcbf51ae, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/models@3.1.0
  - @rocket.chat/emitter@0.34.0
  - @rocket.chat/core-services@1.1.0
  - @rocket.chat/core-typings@9.1.0
  - @rocket.chat/rest-typings@9.1.0
  - @rocket.chat/license@1.2.3
  - @rocket.chat/network-broker@0.2.42
  - @rocket.chat/http-router@7.9.26

  </details>

## 0.4.0-rc.0

### Minor Changes

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Supports federated rooms on Matrix room version 12: invites to version 12 rooms and DMs created on other homeservers reach Rocket.Chat users, who can accept them and exchange messages as in rooms on earlier versions. Rooms joined from an invite sent by a user on a different server than the one that created the room now show the creating server after the room name, as they already did once the room was renamed.

### Patch Changes

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Rejects incoming federated events over the Matrix limits (more than 20 `prev_events`, more than 10 `auth_events`, or larger than 64 KiB) before validating them, so oversized events are cheap to refuse and no longer produce unbounded log lines

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Fixes rooms joined from a federated invite showing up as a DM named after the inviter instead of under the room's name, when the inviting homeserver (such as tuwunel) sends the invite without `unsigned` data

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Fixes messages sent to a federated room failing for good with "Unable to process event, we don't have complete state yet" after joining it, when the remote server delivered the join while the room's history was still being fetched

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Fixes federated events, such as a remote user joining, being permanently rejected when they arrive before the events that authorize them; the missing events are now fetched from the sending server and the event is processed once they are stored

- ([#43657](https://github.com/RocketChat/Rocket.Chat/pull/43657)) Fixes federated invites failing when the inviting server sends a room join rule without a value; such rooms are now treated as invite-only

- <details><summary>Updated dependencies [9a6c98b451d84dd15d9cf7b628641b7bbb5924d1, 9971f492da4960edce747fa9feb07c7fc332dbac, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 1cb836204af9f9e59b64db1dba9df53836e927a0, 46cba6391140d334aecbe764a0fc3341feb27ce9, 17b9f5a0a07f83c42e4b198c38a6bf2fc9d5589e, 25a232e58bd49fa2cbad86f13a8e935c0a703170, fe0c8f942f64643988f6f0a089c4402fcdb5a55b, c5122522318b69d930199043b89ce2aadcbf51ae, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/models@3.1.0-rc.0
  - @rocket.chat/emitter@0.34.0-rc.0
  - @rocket.chat/core-services@1.1.0-rc.0
  - @rocket.chat/core-typings@9.1.0-rc.0
  - @rocket.chat/rest-typings@9.1.0-rc.0
  - @rocket.chat/network-broker@0.2.42-rc.0
  - @rocket.chat/license@1.2.3-rc.0
  - @rocket.chat/http-router@7.9.26-rc.0

  </details>

## 0.3.1

### Patch Changes

- ([#42363](https://github.com/RocketChat/Rocket.Chat/pull/42363)) Updates the native emoji set to Emoji 17.0 (emojibase 17), adding the newly released emojis to the emoji picker, shortcodes, PDF chat transcripts and federated reactions

- ([#42415](https://github.com/RocketChat/Rocket.Chat/pull/42415)) Fixes local users' typing indicators never being sent to federated rooms in microservices deployments.

- ([#42927](https://github.com/RocketChat/Rocket.Chat/pull/42927)) Changes the room version of newly created federated rooms from 10 to 11; existing rooms keep their version

- ([#42927](https://github.com/RocketChat/Rocket.Chat/pull/42927)) Fixes message edits and deletions received from federated rooms being applied without first checking them against the Matrix rules for edits and redactions

- Fixes federated requests being rejected when the remote server sends unquoted parameters in its `X-Matrix` authorization header

- ([#43147](https://github.com/RocketChat/Rocket.Chat/pull/43147)) Fixes the Matrix federation answering every `/.well-known` path with an error, which hid other discovery documents the workspace serves there

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 687d88ff58975ac7d21ec059a0d151dcb75d8bd6, 12f0c0a9d48ded61bd12ba2e3dcee7b3d877e860, dd082311778ac467d36a72589bc675f1ab2b2cbe, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 857482ad1e0c6330fb57f96db40d2b08676bbf7e, 575d467b826f8057995e4cabad4c8369cfd45409, 575d467b826f8057995e4cabad4c8369cfd45409, 203d5ff96b613a12f85d9e59c57b4d177a4858c0, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 3dcddc61941c7896bc750220220cc7d5b72b9b46, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 4c152661022d34bfbe9bf78811eac286a31c47a5, cc5554d63e7341925dd7fd5844d77bd51834b572, 2559423eb2c897c5f1fe8c968c02380009a97df9, eaf5cedcce9f8e800415b4c49bce242f661462ea, 9a520fcd54321e154374182698c825aa09e87cc7, 1df95ff2d31f1e077084596f0024c3e2c53ca1df, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, 40243c4ba0ed19120a571d37883aec203af1b747, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, eb808dd70cfbd41a127d8655c62a21c4658fd2c0, bff76c34b21caddbc316d69b62fac858a73d7164, 61bdf0d5afb6714ea3cef087758f1d0eb3bfef45, 857482ad1e0c6330fb57f96db40d2b08676bbf7e, a39b03fe5c248079365162e31994e1dece63e7c2, 6c23db12912236374f41ae8f43ca7409b7b8b56c, 5feb08c8d83883c4142fda5d98cd1e1435d5d3b8]:</summary>
  - @rocket.chat/core-typings@9.0.0
  - @rocket.chat/rest-typings@9.0.0
  - @rocket.chat/core-services@1.0.0
  - @rocket.chat/models@3.0.0
  - @rocket.chat/emitter@0.33.1
  - @rocket.chat/license@1.2.2
  - @rocket.chat/network-broker@0.2.41
  - @rocket.chat/http-router@7.9.25

  </details>

## 0.3.1-rc.1

### Patch Changes

- Fixes federated requests being rejected when the remote server sends unquoted parameters in its `X-Matrix` authorization header

- <details><summary>Updated dependencies [203d5ff96b613a12f85d9e59c57b4d177a4858c0]:</summary>
  - @rocket.chat/core-services@1.0.0-rc.1
  - @rocket.chat/core-typings@9.0.0-rc.6
  - @rocket.chat/rest-typings@9.0.0-rc.6

  </details>

## 0.3.1-rc.0

### Patch Changes

- ([#42363](https://github.com/RocketChat/Rocket.Chat/pull/42363)) Updates the native emoji set to Emoji 17.0 (emojibase 17), adding the newly released emojis to the emoji picker, shortcodes, PDF chat transcripts and federated reactions

- ([#42415](https://github.com/RocketChat/Rocket.Chat/pull/42415)) Fixes local users' typing indicators never being sent to federated rooms in microservices deployments.

- ([#42927](https://github.com/RocketChat/Rocket.Chat/pull/42927)) Changes the room version of newly created federated rooms from 10 to 11; existing rooms keep their version

- ([#42927](https://github.com/RocketChat/Rocket.Chat/pull/42927)) Fixes message edits and deletions received from federated rooms being applied without first checking them against the Matrix rules for edits and redactions

- ([#43147](https://github.com/RocketChat/Rocket.Chat/pull/43147)) Fixes the Matrix federation answering every `/.well-known` path with an error, which hid other discovery documents the workspace serves there

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 12f0c0a9d48ded61bd12ba2e3dcee7b3d877e860, dd082311778ac467d36a72589bc675f1ab2b2cbe, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 857482ad1e0c6330fb57f96db40d2b08676bbf7e, 575d467b826f8057995e4cabad4c8369cfd45409, 575d467b826f8057995e4cabad4c8369cfd45409, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, cc5554d63e7341925dd7fd5844d77bd51834b572, 2559423eb2c897c5f1fe8c968c02380009a97df9, eaf5cedcce9f8e800415b4c49bce242f661462ea, 9a520fcd54321e154374182698c825aa09e87cc7, 1df95ff2d31f1e077084596f0024c3e2c53ca1df, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, 40243c4ba0ed19120a571d37883aec203af1b747, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, eb808dd70cfbd41a127d8655c62a21c4658fd2c0, 61bdf0d5afb6714ea3cef087758f1d0eb3bfef45, 857482ad1e0c6330fb57f96db40d2b08676bbf7e, a39b03fe5c248079365162e31994e1dece63e7c2, 6c23db12912236374f41ae8f43ca7409b7b8b56c, 5feb08c8d83883c4142fda5d98cd1e1435d5d3b8]:</summary>
  - @rocket.chat/core-typings@9.0.0-rc.0
  - @rocket.chat/rest-typings@9.0.0-rc.0
  - @rocket.chat/core-services@1.0.0-rc.0
  - @rocket.chat/models@3.0.0-rc.0
  - @rocket.chat/emitter@0.33.1-rc.0
  - @rocket.chat/network-broker@0.2.41-rc.0
  - @rocket.chat/license@1.2.2-rc.0
  - @rocket.chat/http-router@7.9.25-rc.0

  </details>

## 0.3.0

### Minor Changes

- ([#41718](https://github.com/RocketChat/Rocket.Chat/pull/41718)) Adds support for federation room version 11 (version 10 remains the default)

### Patch Changes

- ([#41872](https://github.com/RocketChat/Rocket.Chat/pull/41872)) Fixes federated user presence never being sent to remote workspaces

- ([#41785](https://github.com/RocketChat/Rocket.Chat/pull/41785)) Fixes federation endpoints rejecting requests that are valid per the Matrix specification:

  - `publicRooms` (GET and POST) required params/fields the spec marks optional
  - `query/profile` rejected spec-valid profile fields such as `m.tz`
  - `get_missing_events` required the optional `limit` field and bounded it
  - `make_join` returned 500 instead of 400 `M_INCOMPATIBLE_ROOM_VERSION` for unsupported room versions
  - `backfill` rejected spec-valid `limit` values
  - `send` rejected an entire transaction when a single PDU didn't match a fixed event shape, instead of reporting failures per PDU

  Also links every federation endpoint to its definition in the Matrix specification.

- <details><summary>Updated dependencies [75e5b937aab6f6884df522af9e4aee2b6463fdfd, e7fd972c86b04b8cf80e7be8ec825f176939203b, 1c48beb3300fe2dcbae5094aca4f27ab2ce985e4, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 38ea6ba80fd0e8d7c41a44278d54703b5d70da56, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 71cb69992cf9f6a85fff7278dbf5481b64b5c735, 7d7a5c403e175df889afe303c34b9154c4ad6d70, 2f18297792c973da326be7253f497d239ea6f2b0, 4be043d9356fd50d2e3e1b585008368f90e95505, 781a3bccc16378284afabae87abf11897c6e1013, b263243745917337314259cf987c0e989cf0cdc9, 4be043d9356fd50d2e3e1b585008368f90e95505, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 6b7ce0cc0f32cda7a78b91effaff5fc02aab4340, 37faaa89ad1b4b721d6054e40a91327bd8140525, 4964afe2dd4301ae02ba0299231fc946920837b9]:</summary>
  - @rocket.chat/models@2.6.0
  - @rocket.chat/core-services@0.17.0
  - @rocket.chat/core-typings@8.9.0
  - @rocket.chat/rest-typings@8.9.0
  - @rocket.chat/license@1.2.1
  - @rocket.chat/network-broker@0.2.40
  - @rocket.chat/http-router@7.9.24

  </details>

## 0.3.0-rc.0

### Minor Changes

- ([#41718](https://github.com/RocketChat/Rocket.Chat/pull/41718)) Use federation room version 11 by default _(changed in a later 8.9.0 release candidate: version 11 is supported, but 10 remains the default)_

### Patch Changes

- ([#41872](https://github.com/RocketChat/Rocket.Chat/pull/41872)) Fixes federated user presence never being sent to remote workspaces

- ([#41785](https://github.com/RocketChat/Rocket.Chat/pull/41785)) Fixes federation endpoints rejecting requests that are valid per the Matrix specification:

  - `publicRooms` (GET and POST) required params/fields the spec marks optional
  - `query/profile` rejected spec-valid profile fields such as `m.tz`
  - `get_missing_events` required the optional `limit` field and bounded it
  - `make_join` returned 500 instead of 400 `M_INCOMPATIBLE_ROOM_VERSION` for unsupported room versions
  - `backfill` rejected spec-valid `limit` values
  - `send` rejected an entire transaction when a single PDU didn't match a fixed event shape, instead of reporting failures per PDU

  Also links every federation endpoint to its definition in the Matrix specification.

- <details><summary>Updated dependencies [75e5b937aab6f6884df522af9e4aee2b6463fdfd, e7fd972c86b04b8cf80e7be8ec825f176939203b, 1c48beb3300fe2dcbae5094aca4f27ab2ce985e4, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 38ea6ba80fd0e8d7c41a44278d54703b5d70da56, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 71cb69992cf9f6a85fff7278dbf5481b64b5c735, 7d7a5c403e175df889afe303c34b9154c4ad6d70, 2f18297792c973da326be7253f497d239ea6f2b0, 4be043d9356fd50d2e3e1b585008368f90e95505, 781a3bccc16378284afabae87abf11897c6e1013, b263243745917337314259cf987c0e989cf0cdc9, 4be043d9356fd50d2e3e1b585008368f90e95505, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 6b7ce0cc0f32cda7a78b91effaff5fc02aab4340, 37faaa89ad1b4b721d6054e40a91327bd8140525, 4964afe2dd4301ae02ba0299231fc946920837b9]:</summary>
  - @rocket.chat/models@2.6.0-rc.0
  - @rocket.chat/core-services@0.17.0-rc.0
  - @rocket.chat/core-typings@8.9.0-rc.0
  - @rocket.chat/rest-typings@8.9.0-rc.0
  - @rocket.chat/license@1.2.1-rc.0
  - @rocket.chat/network-broker@0.2.40-rc.0
  - @rocket.chat/http-router@7.9.24-rc.0

  </details>

## 0.2.1

### Patch Changes

- ([#41717](https://github.com/RocketChat/Rocket.Chat/pull/41717)) Fixes federation endpoints rejecting valid requests, which broke:

  - room history backfill
  - image thumbnails
  - room message pagination
  - accepting an invite from another homeserver

- <details><summary>Updated dependencies [097884fb750bb68396a299230e2f20219dfe0e5a, 4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, 18f5eb45d098ca64d403fdae4704211000efba29, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 6dc66fbe33b7dae6e386e51dadb56b0a70994e80, 20528861308cee6561444fd970c9a080013a7ecf, 5deefe2766132f13118f38dc42cf1c9895208961, 8984df841e1ecc46198e073982adabc1f069c352, 7f9592dc92567993f41d0e3510ecc9c00637a4cc, a9f3e6cd3f31eac17bec626287fcf815d802e9b9, 742009a09148e33d141f50691cdec0f7e9818535]:</summary>
  - @rocket.chat/rest-typings@8.8.0
  - @rocket.chat/core-typings@8.8.0
  - @rocket.chat/models@2.5.0
  - @rocket.chat/core-services@0.16.0
  - @rocket.chat/network-broker@0.2.39

  </details>

## 0.2.1-rc.0

### Patch Changes

- ([#41717](https://github.com/RocketChat/Rocket.Chat/pull/41717)) Fixes federation endpoints rejecting valid requests, which broke:

  - room history backfill
  - image thumbnails
  - room message pagination
  - accepting an invite from another homeserver

- <details><summary>Updated dependencies [097884fb750bb68396a299230e2f20219dfe0e5a, 4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, 18f5eb45d098ca64d403fdae4704211000efba29, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 6dc66fbe33b7dae6e386e51dadb56b0a70994e80, 20528861308cee6561444fd970c9a080013a7ecf, 5deefe2766132f13118f38dc42cf1c9895208961, 8984df841e1ecc46198e073982adabc1f069c352, 7f9592dc92567993f41d0e3510ecc9c00637a4cc, a9f3e6cd3f31eac17bec626287fcf815d802e9b9, 742009a09148e33d141f50691cdec0f7e9818535]:</summary>
  - @rocket.chat/rest-typings@8.8.0-rc.0
  - @rocket.chat/core-typings@8.8.0-rc.0
  - @rocket.chat/models@2.5.0-rc.0
  - @rocket.chat/core-services@0.16.0-rc.0
  - @rocket.chat/license@1.2.0
  - @rocket.chat/emitter@0.33.0
  - @rocket.chat/http-router@7.9.23
  - @rocket.chat/network-broker@0.2.39-rc.0

  </details>

## 0.2.0

### Minor Changes

- ([#39324](https://github.com/RocketChat/Rocket.Chat/pull/39324)) Adds support for running Rocket.Chat in FIPS mode. The monolith and all microservices (ddp-streamer, account-service, authorization-service, presence-service, queue-worker, omnichannel-transcript) can now enforce FIPS-compliant cryptography via Node.js/OpenSSL FIPS, with dedicated FIPS Docker images. Running in FIPS mode requires a license including the new `fips` module, and FIPS status is now reported in server logs and statistics.

### Patch Changes

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 4b57346a59b5c9433c25845c886be11af1bf71d4, 8d8cd01d0a4e6872ed543320c966efd52140e884, 6ebabce27a153d36ea8426f3257ffff880e820bc, ffe1b646226eeeda5a4d4697c831e568ec1eec64, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, 719e3db9734708e812ceb33483ffaa2e064b4d59, b2b5edf5b37be3ee070290553f6aec42c39c98f6, 74d6cacb77cc2b029dfd1a12890cfcae7fd540cb, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17, 1cc7bbdef9330899a8207d3d55130f48321d68f1]:</summary>
  - @rocket.chat/core-typings@8.7.0
  - @rocket.chat/models@2.4.0
  - @rocket.chat/rest-typings@8.7.0
  - @rocket.chat/core-services@0.15.0
  - @rocket.chat/license@1.2.0
  - @rocket.chat/network-broker@0.2.38

  </details>

## 0.2.0-rc.0

### Minor Changes

- ([#39324](https://github.com/RocketChat/Rocket.Chat/pull/39324)) Adds support for running Rocket.Chat in FIPS mode. The monolith and all microservices (ddp-streamer, account-service, authorization-service, presence-service, queue-worker, omnichannel-transcript) can now enforce FIPS-compliant cryptography via Node.js/OpenSSL FIPS, with dedicated FIPS Docker images. Running in FIPS mode requires a license including the new `fips` module, and FIPS status is now reported in server logs and statistics.

### Patch Changes

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 4b57346a59b5c9433c25845c886be11af1bf71d4, 8d8cd01d0a4e6872ed543320c966efd52140e884, 6ebabce27a153d36ea8426f3257ffff880e820bc, ffe1b646226eeeda5a4d4697c831e568ec1eec64, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, 719e3db9734708e812ceb33483ffaa2e064b4d59, b2b5edf5b37be3ee070290553f6aec42c39c98f6, 74d6cacb77cc2b029dfd1a12890cfcae7fd540cb, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17, 1cc7bbdef9330899a8207d3d55130f48321d68f1]:</summary>
  - @rocket.chat/core-typings@8.7.0-rc.0
  - @rocket.chat/models@2.4.0-rc.0
  - @rocket.chat/rest-typings@8.7.0-rc.0
  - @rocket.chat/core-services@0.15.0-rc.0
  - @rocket.chat/license@1.2.0-rc.0
  - @rocket.chat/network-broker@0.2.38-rc.0

  </details>

## 0.1.6

### Patch Changes

- ([#41046](https://github.com/RocketChat/Rocket.Chat/pull/41046)) Fixes an issue where editing or deleting a message in a federated room caused subsequent messages to stop syncing between servers

  Note: this prevents the issue from happening, but does not restore rooms that are already affected. Recovering those requires a separate, one-time repair.

- ([#40839](https://github.com/RocketChat/Rocket.Chat/pull/40839)) Fixes an issue where `description` was incorrectly being used as alternative text for image attachments

- <details><summary>Updated dependencies [73e12e1707baea845395e0582892f65456598672, a7279cebc73edfa4b991eb593730c08e8f5e9001, 7380c44c751eff9ee624d80bf26370411ffed78b, f4f361234f00bd44efe348df4355e9d3cf80efe0, 9a36221f1fbf5ca417325204637c9f32fe760443, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, 9a36221f1fbf5ca417325204637c9f32fe760443, 9a36221f1fbf5ca417325204637c9f32fe760443, fa685d0ddfdf1167705a58b5d846a993144e3734, 6bd9182ae1d914a55e70866db43e8d2038f7be28, 6fa5378a940cbc809800b3c7d7c0639810bb0ab8, f63b965f82b0ddc590c633706f7c31c8c5251b53]:</summary>
  - @rocket.chat/models@2.3.1
  - @rocket.chat/core-services@0.14.2
  - @rocket.chat/core-typings@8.6.0
  - @rocket.chat/rest-typings@8.6.0
  - @rocket.chat/network-broker@0.2.37

  </details>

## 0.1.6-rc.1

### Patch Changes

- ([#41046](https://github.com/RocketChat/Rocket.Chat/pull/41046)) Fixes an issue where editing or deleting a message in a federated room caused subsequent messages to stop syncing between servers

  Note: this prevents the issue from happening, but does not restore rooms that are already affected. Recovering those requires a separate, one-time repair.

- <details><summary>Updated dependencies [6fa5378a940cbc809800b3c7d7c0639810bb0ab8]:</summary>
  - @rocket.chat/core-typings@8.6.0-rc.1
  - @rocket.chat/rest-typings@8.6.0-rc.1

  </details>

## 0.1.6-rc.0

### Patch Changes

- ([#40839](https://github.com/RocketChat/Rocket.Chat/pull/40839)) Fixes an issue where `description` was incorrectly being used as alternative text for image attachments

- <details><summary>Updated dependencies [73e12e1707baea845395e0582892f65456598672, a7279cebc73edfa4b991eb593730c08e8f5e9001, 7380c44c751eff9ee624d80bf26370411ffed78b, f4f361234f00bd44efe348df4355e9d3cf80efe0, 9a36221f1fbf5ca417325204637c9f32fe760443, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, 9a36221f1fbf5ca417325204637c9f32fe760443, 9a36221f1fbf5ca417325204637c9f32fe760443, fa685d0ddfdf1167705a58b5d846a993144e3734, 6bd9182ae1d914a55e70866db43e8d2038f7be28, f63b965f82b0ddc590c633706f7c31c8c5251b53]:</summary>
  - @rocket.chat/models@2.3.1-rc.0
  - @rocket.chat/core-services@0.14.2-rc.0
  - @rocket.chat/core-typings@8.6.0-rc.0
  - @rocket.chat/rest-typings@8.6.0-rc.0
  - @rocket.chat/network-broker@0.2.37-rc.0

  </details>

## 0.1.5

### Patch Changes

- ([#40938](https://github.com/RocketChat/Rocket.Chat/pull/40938) by [@dionisio-bot](https://github.com/dionisio-bot)) Fixes an issue where `description` was incorrectly being used as alternative text for image attachments

- <details><summary>Updated dependencies [01a184640f635866bf4c1c612696acc4eed62311]:</summary>
  - @rocket.chat/core-typings@8.5.1
  - @rocket.chat/rest-typings@8.5.1

  </details>

## 0.1.4

### Patch Changes

- <details><summary>Updated dependencies [f7d47dd3517ec14ca2ec5c3c95fcdf9e1e2fb8b0, 4c3984593017d59edd631bf8ae4f35f9d3c3db36, b6b04aadfcc8558f888b334e37c46a77e5816237, 4704bf81ca370f120af32185a7c55407a26f8514, 12897e25d0dc25b7373f5264d38f38a5a7444257, e45585b70a3a7b75434c88e4b2ea9af0a0764a76, b1c2668b74bfb49ebaefe2f581b2f8be5d4d1dd6]:</summary>
  - @rocket.chat/models@2.3.0
  - @rocket.chat/rest-typings@8.5.0
  - @rocket.chat/core-typings@8.5.0
  - @rocket.chat/network-broker@0.2.36
  - @rocket.chat/core-services@0.14.1

  </details>

## 0.1.4-rc.0

### Patch Changes

- <details><summary>Updated dependencies [f7d47dd3517ec14ca2ec5c3c95fcdf9e1e2fb8b0, 4c3984593017d59edd631bf8ae4f35f9d3c3db36, ae9f740d6af20557eac61b4af902c868b4132b49, b6b04aadfcc8558f888b334e37c46a77e5816237, 4704bf81ca370f120af32185a7c55407a26f8514, 12897e25d0dc25b7373f5264d38f38a5a7444257, e45585b70a3a7b75434c88e4b2ea9af0a0764a76, b1c2668b74bfb49ebaefe2f581b2f8be5d4d1dd6]:</summary>
  - @rocket.chat/models@2.3.0-rc.0
  - @rocket.chat/rest-typings@8.5.0-rc.0
  - @rocket.chat/core-typings@8.5.0-rc.0
  - @rocket.chat/core-services@0.14.1-rc.0
  - @rocket.chat/network-broker@0.2.36-rc.0

  </details>

## 0.1.3

### Patch Changes

- ([#40114](https://github.com/RocketChat/Rocket.Chat/pull/40114)) Fixes a bug preventing users to join a room after being banned and unbanned.

- <details><summary>Updated dependencies [21cd54f87de5837fe6c999a44bd15be34b9fe905, 278b84f78360e53792a2e5d7620615039a0e15e9, 12c44d2db65af9f90c741da621164f5738fc19f5, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 9713af36f5c0d673f2d2093015f322341706bab0, f3fa3ee2f2e53b777de9abd466f1b76a1ec1b96c, c544b805d1c03f8eae9d061cd48838206207a7c9, 4e99ff6c1a99ac569cf444f9de9b5fe5ac3262b2, 8c0e16ca29b393cfa50b425520db48ba5a74f678, f4dfb8ddc2049692371aeb084110b5768151b5df]:</summary>
  - @rocket.chat/core-services@0.14.0
  - @rocket.chat/models@2.2.0
  - @rocket.chat/core-typings@8.4.0
  - @rocket.chat/rest-typings@8.4.0
  - @rocket.chat/network-broker@0.2.35
  - @rocket.chat/license@1.1.16
  - @rocket.chat/http-router@7.9.23

  </details>

## 0.1.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.4.0-rc.2
  - @rocket.chat/rest-typings@8.4.0-rc.2
  - @rocket.chat/license@1.1.16-rc.2
  - @rocket.chat/core-services@0.14.0-rc.2
  - @rocket.chat/http-router@7.9.23-rc.2
  - @rocket.chat/models@2.2.0-rc.2
  - @rocket.chat/network-broker@0.2.35-rc.2

  </details>

## 0.1.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-services@0.14.0-rc.1
  - @rocket.chat/network-broker@0.2.35-rc.1
  - @rocket.chat/core-typings@8.4.0-rc.1
  - @rocket.chat/rest-typings@8.4.0-rc.1
  - @rocket.chat/license@1.1.16-rc.1
  - @rocket.chat/http-router@7.9.23-rc.1
  - @rocket.chat/models@2.2.0-rc.1

  </details>

## 0.1.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-services@0.13.4
  - @rocket.chat/core-typings@8.3.2
  - @rocket.chat/rest-typings@8.3.2
  - @rocket.chat/license@1.1.15
  - @rocket.chat/http-router@7.9.22
  - @rocket.chat/models@2.1.4
  - @rocket.chat/network-broker@0.2.34

  </details>

## 0.1.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.1
  - @rocket.chat/rest-typings@8.3.1
  - @rocket.chat/license@1.1.14
  - @rocket.chat/core-services@0.13.3
  - @rocket.chat/http-router@7.9.21
  - @rocket.chat/models@2.1.3
  - @rocket.chat/network-broker@0.2.33

  </details>

## 0.1.3-rc.0

### Patch Changes

- ([#40114](https://github.com/RocketChat/Rocket.Chat/pull/40114)) Fixes a bug preventing users to join a room after being banned and unbanned.

- <details><summary>Updated dependencies [21cd54f87de5837fe6c999a44bd15be34b9fe905, 278b84f78360e53792a2e5d7620615039a0e15e9, 12c44d2db65af9f90c741da621164f5738fc19f5, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 9713af36f5c0d673f2d2093015f322341706bab0, f3fa3ee2f2e53b777de9abd466f1b76a1ec1b96c, c544b805d1c03f8eae9d061cd48838206207a7c9, 4e99ff6c1a99ac569cf444f9de9b5fe5ac3262b2, 8c0e16ca29b393cfa50b425520db48ba5a74f678, f4dfb8ddc2049692371aeb084110b5768151b5df]:</summary>
  - @rocket.chat/core-services@0.14.0-rc.0
  - @rocket.chat/models@2.2.0-rc.0
  - @rocket.chat/core-typings@8.4.0-rc.0
  - @rocket.chat/rest-typings@8.4.0-rc.0
  - @rocket.chat/network-broker@0.2.33-rc.0
  - @rocket.chat/license@1.1.14-rc.0
  - @rocket.chat/http-router@7.9.21-rc.0

  </details>

## 0.1.0

### Minor Changes

- ([#39750](https://github.com/RocketChat/Rocket.Chat/pull/39750)) Adds support to name changes on federated rooms

### Patch Changes

- ([#39752](https://github.com/RocketChat/Rocket.Chat/pull/39752)) Fixes an issue on Federation where all domains ending with the pattern where being allowed to communicate, the feature is meant to work with a list, url by url

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [602b20a8c570b895eb296ecfe39c9b7fcb12fabd, e2068892bf1ffc88b15ab71ad743cf84e5d31ed5, cd2fc208d351032c0b729755af4886665dca08b6, a4e3c1635d55ec4ce04cbde741426770e43581fb, 539659af22bc19880eda047dfc0b152472ccb65c, 5518503736b72674753e711ba4089d177ab988a5, a4341ec67d1f0413f30bbabfd292d1b0a41728b2, 40253146de8d8f83737e71b0ade7c67e0c295a28, 803b8075514de54c9ff34ba0c9aa3ee5fc3bbe61, 1361a1f4f1e3c0cc3f2a191cef8eccc12a714cde, 2a2701098536b32143003be8d267891978c708c9, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, 37acece030bc9f39bdaa86ab0130eb818332033e, d8baf395181b70fef9ce448eb509f65b66049615, ddc0ed34b03072362d166f1160104a9332b362e8, d83a1a9753464ee916845b3c88757bbcf76884a5, eae3fb3136bd0b48294c050a71b0a36d05ca02b0, 4c2e444216efd514ab406fe8e9cd127ef971d566, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, 78b3fe3ef20e3a545b84551ba3f85cb40e862ba7, 98a6c58a38c053c60db2b4d53a9df0e94fecf0ba, 29b453e1def8092a8d78c28736e2bfb24229717b, 39f2e87e1caa6842e69155f033205cfdc4767b9e, c117492ad90d291a361eedc929506f557495caf7, 7c7324184589a15bf3e67b4f0c1cc222f8d48db3]:</summary>
  - @rocket.chat/models@2.1.2
  - @rocket.chat/rest-typings@8.3.0
  - @rocket.chat/network-broker@0.2.32
  - @rocket.chat/core-services@0.13.2
  - @rocket.chat/core-typings@8.3.0
  - @rocket.chat/http-router@7.9.20
  - @rocket.chat/license@1.1.13

  </details>

## 0.1.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.4
  - @rocket.chat/rest-typings@8.3.0-rc.4
  - @rocket.chat/license@1.1.13-rc.4
  - @rocket.chat/core-services@0.13.2-rc.4
  - @rocket.chat/http-router@7.9.20-rc.4
  - @rocket.chat/models@2.1.2-rc.4
  - @rocket.chat/network-broker@0.2.32-rc.4

  </details>

## 0.1.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.3
  - @rocket.chat/rest-typings@8.3.0-rc.3
  - @rocket.chat/license@1.1.13-rc.3
  - @rocket.chat/core-services@0.13.2-rc.3
  - @rocket.chat/http-router@7.9.20-rc.3
  - @rocket.chat/models@2.1.2-rc.3
  - @rocket.chat/network-broker@0.2.32-rc.3

  </details>

## 0.1.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.2
  - @rocket.chat/rest-typings@8.3.0-rc.2
  - @rocket.chat/license@1.1.13-rc.2
  - @rocket.chat/core-services@0.13.2-rc.2
  - @rocket.chat/http-router@7.9.20-rc.2
  - @rocket.chat/models@2.1.2-rc.2
  - @rocket.chat/network-broker@0.2.32-rc.2

  </details>

## 0.1.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.1
  - @rocket.chat/rest-typings@8.3.0-rc.1
  - @rocket.chat/license@1.1.13-rc.1
  - @rocket.chat/core-services@0.13.2-rc.1
  - @rocket.chat/http-router@7.9.20-rc.1
  - @rocket.chat/models@2.1.2-rc.1
  - @rocket.chat/network-broker@0.2.32-rc.1

  </details>

## 0.1.0-rc.0

### Minor Changes

- ([#39750](https://github.com/RocketChat/Rocket.Chat/pull/39750)) Adds support to name changes on federated rooms

### Patch Changes

- ([#39752](https://github.com/RocketChat/Rocket.Chat/pull/39752)) Fixes an issue on Federation where all domains ending with the pattern where being allowed to communicate, the feature is meant to work with a list, url by url

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [602b20a8c570b895eb296ecfe39c9b7fcb12fabd, e2068892bf1ffc88b15ab71ad743cf84e5d31ed5, cd2fc208d351032c0b729755af4886665dca08b6, a4e3c1635d55ec4ce04cbde741426770e43581fb, 539659af22bc19880eda047dfc0b152472ccb65c, 5518503736b72674753e711ba4089d177ab988a5, a4341ec67d1f0413f30bbabfd292d1b0a41728b2, 40253146de8d8f83737e71b0ade7c67e0c295a28, 803b8075514de54c9ff34ba0c9aa3ee5fc3bbe61, 1361a1f4f1e3c0cc3f2a191cef8eccc12a714cde, 2a2701098536b32143003be8d267891978c708c9, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, 37acece030bc9f39bdaa86ab0130eb818332033e, d8baf395181b70fef9ce448eb509f65b66049615, ddc0ed34b03072362d166f1160104a9332b362e8, d83a1a9753464ee916845b3c88757bbcf76884a5, eae3fb3136bd0b48294c050a71b0a36d05ca02b0, 4c2e444216efd514ab406fe8e9cd127ef971d566, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, 78b3fe3ef20e3a545b84551ba3f85cb40e862ba7, 98a6c58a38c053c60db2b4d53a9df0e94fecf0ba, 29b453e1def8092a8d78c28736e2bfb24229717b, 39f2e87e1caa6842e69155f033205cfdc4767b9e, c117492ad90d291a361eedc929506f557495caf7, 7c7324184589a15bf3e67b4f0c1cc222f8d48db3]:</summary>
  - @rocket.chat/models@2.1.2-rc.0
  - @rocket.chat/rest-typings@8.3.0-rc.0
  - @rocket.chat/network-broker@0.2.32-rc.0
  - @rocket.chat/core-services@0.13.2-rc.0
  - @rocket.chat/core-typings@8.3.0-rc.0
  - @rocket.chat/http-router@7.9.20-rc.0
  - @rocket.chat/license@1.1.13-rc.0

  </details>

## 0.0.14

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.1
  - @rocket.chat/rest-typings@8.2.1
  - @rocket.chat/license@1.1.12
  - @rocket.chat/core-services@0.13.1
  - @rocket.chat/http-router@7.9.19
  - @rocket.chat/models@2.1.1
  - @rocket.chat/network-broker@0.2.31

  </details>

## 0.0.13

### Patch Changes

- ([#38596](https://github.com/RocketChat/Rocket.Chat/pull/38596)) Adjusts the minimum supported MongoDB version from 8.2 (Rapid Release with short support lifecycle) to 8, ensuring stable and long-term compatibility

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34, 11e1c51f0867a35c69ce9b6eeca25dbbe2c71872, 88da141f3c2af6f91980c7ca8b8777161f99a068, 1c474580b768358b49c93002b1277e7065df02fe, 75d089ca40248af963d7cd2a8034c3c6de6b971e, 3b003e6b69c11b280d55bcc8db2f3e4ae7a4a573, 87faec13b3c0efc3e85627f9b70c4561b7231416, 508b4a17d76dc1cd7d3a55bdba826216f51432e2, 123aebec2caa74b17d2b5dcbd2a2db2e687cf3ac]:</summary>
  - @rocket.chat/core-typings@8.2.0
  - @rocket.chat/models@2.1.0
  - @rocket.chat/core-services@0.13.0
  - @rocket.chat/rest-typings@8.2.0
  - @rocket.chat/http-router@7.9.18
  - @rocket.chat/license@1.1.11
  - @rocket.chat/network-broker@0.2.30

  </details>

## 0.0.13-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.2
  - @rocket.chat/rest-typings@8.2.0-rc.2
  - @rocket.chat/license@1.1.11-rc.2
  - @rocket.chat/core-services@0.13.0-rc.2
  - @rocket.chat/http-router@7.9.18-rc.2
  - @rocket.chat/models@2.1.0-rc.2
  - @rocket.chat/network-broker@0.2.30-rc.2

  </details>

## 0.0.13-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.1
  - @rocket.chat/rest-typings@8.2.0-rc.1
  - @rocket.chat/license@1.1.11-rc.1
  - @rocket.chat/core-services@0.13.0-rc.1
  - @rocket.chat/http-router@7.9.18-rc.1
  - @rocket.chat/models@2.1.0-rc.1
  - @rocket.chat/network-broker@0.2.30-rc.1

  </details>

## 0.0.13-rc.0

### Patch Changes

- ([#38596](https://github.com/RocketChat/Rocket.Chat/pull/38596)) Adjusts the minimum supported MongoDB version from 8.2 (Rapid Release with short support lifecycle) to 8, ensuring stable and long-term compatibility

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34, 11e1c51f0867a35c69ce9b6eeca25dbbe2c71872, 88da141f3c2af6f91980c7ca8b8777161f99a068, 1c474580b768358b49c93002b1277e7065df02fe, 75d089ca40248af963d7cd2a8034c3c6de6b971e, 3b003e6b69c11b280d55bcc8db2f3e4ae7a4a573, 87faec13b3c0efc3e85627f9b70c4561b7231416, 508b4a17d76dc1cd7d3a55bdba826216f51432e2, 123aebec2caa74b17d2b5dcbd2a2db2e687cf3ac]:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.0
  - @rocket.chat/models@2.1.0-rc.0
  - @rocket.chat/core-services@0.13.0-rc.0
  - @rocket.chat/rest-typings@8.2.0-rc.0
  - @rocket.chat/http-router@7.9.18-rc.0
  - @rocket.chat/license@1.1.11-rc.0
  - @rocket.chat/network-broker@0.2.30-rc.0

  </details>

## 0.0.12

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.1
  - @rocket.chat/rest-typings@8.1.1
  - @rocket.chat/license@1.1.10
  - @rocket.chat/core-services@0.12.3
  - @rocket.chat/http-router@7.9.17
  - @rocket.chat/models@2.0.3
  - @rocket.chat/network-broker@0.2.29

  </details>

## 0.0.11

### Patch Changes

- <details><summary>Updated dependencies [f4fa393fccb6abefbe6fb6550563e8ca21fc792d, 7b51ba84340480fa28e85c8f35d9d2f947d3250e, fd319d58a621d66c20029fd962ddb24a1a24ecc3, 5c3c52b1fc8b0bd52d4744614ad4d2b8e2e03937, 6654c5b481f91bdcb03d68ee0f3a12d58201137e, 020dfbcab6a940ca2e03d802d0f6b54714a34aa2, 5fa150953b86ff36face25083ed49e8c97a8044d, 05c415b94cb91907de39a39c6d277579258f334e, ccd76942bf74322f21deb855af5348856463b82a]:</summary>
  - @rocket.chat/models@2.0.2
  - @rocket.chat/core-services@0.12.2
  - @rocket.chat/rest-typings@8.1.0
  - @rocket.chat/core-typings@8.1.0
  - @rocket.chat/license@1.1.9
  - @rocket.chat/http-router@7.9.16
  - @rocket.chat/network-broker@0.2.28

  </details>

## 0.0.11-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-services@0.12.2-rc.2
  - @rocket.chat/core-typings@8.1.0-rc.2
  - @rocket.chat/rest-typings@8.1.0-rc.2
  - @rocket.chat/network-broker@0.2.28-rc.2
  - @rocket.chat/license@1.1.9-rc.2
  - @rocket.chat/http-router@7.9.16-rc.2
  - @rocket.chat/models@2.0.2-rc.2

  </details>

## 0.0.11-rc.1

### Patch Changes

- <details><summary>Updated dependencies [fd319d58a621d66c20029fd962ddb24a1a24ecc3]:</summary>
  - @rocket.chat/rest-typings@8.1.0-rc.1
  - @rocket.chat/core-services@0.12.1-rc.1
  - @rocket.chat/http-router@7.9.15-rc.1
  - @rocket.chat/models@2.0.1-rc.1
  - @rocket.chat/network-broker@0.2.27-rc.1
  - @rocket.chat/core-typings@8.1.0-rc.1
  - @rocket.chat/license@1.1.8-rc.1

  </details>

## 0.0.11-rc.0

### Patch Changes

- <details><summary>Updated dependencies [f4fa393fccb6abefbe6fb6550563e8ca21fc792d, 7b51ba84340480fa28e85c8f35d9d2f947d3250e, 5c3c52b1fc8b0bd52d4744614ad4d2b8e2e03937, 6654c5b481f91bdcb03d68ee0f3a12d58201137e, 020dfbcab6a940ca2e03d802d0f6b54714a34aa2, 5fa150953b86ff36face25083ed49e8c97a8044d, 05c415b94cb91907de39a39c6d277579258f334e, ccd76942bf74322f21deb855af5348856463b82a]:</summary>
  - @rocket.chat/models@2.0.1-rc.0
  - @rocket.chat/core-services@0.12.1-rc.0
  - @rocket.chat/rest-typings@8.1.0-rc.0
  - @rocket.chat/core-typings@8.1.0-rc.0
  - @rocket.chat/license@1.1.8-rc.0
  - @rocket.chat/http-router@7.9.15-rc.0
  - @rocket.chat/network-broker@0.2.27-rc.0

  </details>

## 0.0.10

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.1
  - @rocket.chat/rest-typings@8.0.1
  - @rocket.chat/license@1.1.8
  - @rocket.chat/core-services@0.12.1
  - @rocket.chat/http-router@7.9.15
  - @rocket.chat/models@2.0.1
  - @rocket.chat/network-broker@0.2.27

  </details>

## 0.0.9

### Patch Changes

- ([#37791](https://github.com/RocketChat/Rocket.Chat/pull/37791)) Fixes an issue where cases of invites that were canceled or disinvited were not being handled.

- ([#37677](https://github.com/RocketChat/Rocket.Chat/pull/37677)) Fixes an issue where membership updates were not reflected when the user was the first member on their own server.

- <details><summary>Updated dependencies [347b8f973440f3e2239f79c00c2d9b430859eef2, b802430fbfdc7fa69a976468dc6dee6f3c4de26f, 872da49986436d2efa65fc42e416b45d706fd59c, 176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, 1baa03cced8f94584da1224ad59cad86f219707a, f3f0b273ab49e9d1048ba43d52eb36005274905e, ac11ea05ffadeca978c794ff38d5199d9acb2c29, a1d65f493fdb039d34ef4f65d243a97931763f4b, ddc935727e9a7275813006d9dcaa7fe866610844, a5a7343a835b04812c70699be1b13e54f0e10d48, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, 476a070b0099b95e4c463ee85960c4dcfbd87120, 239f4b1171bcf448cfba345cc90c4b5cd7c21afc, dc67590d14d510b069dee074c55314c56f74bb11, be80b724a636877294b5e5baa501d070941131dd, 4aa3634186d97f4144c39f6b42a65107d3d30df0, dccdcc5b4a0da4814f72a020bc4eccb8ea2497d8, 5ac1863be4c6e82666989f4b569928c0805691ff, ec0f8b435dd12c218adffa8892737c7ced4debb8, cb3c5e3455606a045f95f168dae6ed32a387697c, 5b3f93c47a03b628d613a77005e92021cd6cee4b]:</summary>
  - @rocket.chat/rest-typings@8.0.0
  - @rocket.chat/core-typings@8.0.0
  - @rocket.chat/models@2.0.0
  - @rocket.chat/core-services@0.12.0
  - @rocket.chat/http-router@7.9.14
  - @rocket.chat/license@1.1.7
  - @rocket.chat/network-broker@0.2.26

  </details>

## 0.0.9-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.5
  - @rocket.chat/rest-typings@8.0.0-rc.5
  - @rocket.chat/license@1.1.7-rc.5
  - @rocket.chat/core-services@0.12.0-rc.5
  - @rocket.chat/http-router@7.9.14-rc.5
  - @rocket.chat/models@2.0.0-rc.5
  - @rocket.chat/network-broker@0.2.26-rc.5

  </details>

## 0.0.9-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.4
  - @rocket.chat/rest-typings@8.0.0-rc.4
  - @rocket.chat/license@1.1.7-rc.4
  - @rocket.chat/core-services@0.12.0-rc.4
  - @rocket.chat/http-router@7.9.14-rc.4
  - @rocket.chat/models@2.0.0-rc.4
  - @rocket.chat/network-broker@0.2.26-rc.4

  </details>

## 0.0.9-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-services@0.12.0-rc.3
  - @rocket.chat/network-broker@0.2.26-rc.3
  - @rocket.chat/core-typings@8.0.0-rc.3
  - @rocket.chat/rest-typings@8.0.0-rc.3
  - @rocket.chat/license@1.1.7-rc.3
  - @rocket.chat/http-router@7.9.14-rc.3
  - @rocket.chat/models@2.0.0-rc.3

  </details>

## 0.0.9-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.2
  - @rocket.chat/rest-typings@8.0.0-rc.2
  - @rocket.chat/license@1.1.7-rc.2
  - @rocket.chat/core-services@0.12.0-rc.2
  - @rocket.chat/http-router@7.9.14-rc.2
  - @rocket.chat/models@2.0.0-rc.2
  - @rocket.chat/network-broker@0.2.26-rc.2

  </details>

## 0.0.9-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.1
  - @rocket.chat/rest-typings@8.0.0-rc.1
  - @rocket.chat/license@1.1.7-rc.1
  - @rocket.chat/core-services@0.12.0-rc.1
  - @rocket.chat/http-router@7.9.14-rc.1
  - @rocket.chat/models@2.0.0-rc.1
  - @rocket.chat/network-broker@0.2.26-rc.1

  </details>

## 0.0.9-rc.0

### Patch Changes

- ([#37791](https://github.com/RocketChat/Rocket.Chat/pull/37791)) Fixes an issue where cases of invites that were canceled or disinvited were not being handled.

- ([#37677](https://github.com/RocketChat/Rocket.Chat/pull/37677)) Fixes an issue where membership updates were not reflected when the user was the first member on their own server.

- <details><summary>Updated dependencies [347b8f973440f3e2239f79c00c2d9b430859eef2, b802430fbfdc7fa69a976468dc6dee6f3c4de26f, 872da49986436d2efa65fc42e416b45d706fd59c, 176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, 1baa03cced8f94584da1224ad59cad86f219707a, f3f0b273ab49e9d1048ba43d52eb36005274905e, ac11ea05ffadeca978c794ff38d5199d9acb2c29, a1d65f493fdb039d34ef4f65d243a97931763f4b, ddc935727e9a7275813006d9dcaa7fe866610844, a5a7343a835b04812c70699be1b13e54f0e10d48, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, 476a070b0099b95e4c463ee85960c4dcfbd87120, 239f4b1171bcf448cfba345cc90c4b5cd7c21afc, dc67590d14d510b069dee074c55314c56f74bb11, be80b724a636877294b5e5baa501d070941131dd, 4aa3634186d97f4144c39f6b42a65107d3d30df0, dccdcc5b4a0da4814f72a020bc4eccb8ea2497d8, 5ac1863be4c6e82666989f4b569928c0805691ff, ec0f8b435dd12c218adffa8892737c7ced4debb8, cb3c5e3455606a045f95f168dae6ed32a387697c, 5b3f93c47a03b628d613a77005e92021cd6cee4b]:</summary>
  - @rocket.chat/rest-typings@8.0.0-rc.0
  - @rocket.chat/core-typings@8.0.0-rc.0
  - @rocket.chat/models@2.0.0-rc.0
  - @rocket.chat/core-services@0.12.0-rc.0
  - @rocket.chat/http-router@7.9.14-rc.0
  - @rocket.chat/license@1.1.7-rc.0
  - @rocket.chat/network-broker@0.2.26-rc.0

  </details>

## 0.0.8

### Patch Changes

- <details><summary>Updated dependencies [eef2b390a8e4664ad4b974e7ea579982245efce5]:</summary>
  - @rocket.chat/core-services@0.11.2
  - @rocket.chat/network-broker@0.2.25
  - @rocket.chat/core-typings@7.13.2
  - @rocket.chat/rest-typings@7.13.2
  - @rocket.chat/license@1.1.6
  - @rocket.chat/http-router@7.9.13
  - @rocket.chat/models@1.8.2

  </details>

## 0.0.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.1
  - @rocket.chat/rest-typings@7.13.1
  - @rocket.chat/license@1.1.5
  - @rocket.chat/core-services@0.11.1
  - @rocket.chat/http-router@7.9.12
  - @rocket.chat/models@1.8.1
  - @rocket.chat/network-broker@0.2.24

  </details>

## 0.0.6

### Patch Changes

- <details><summary>Updated dependencies [8596daf01ac84864caa63dd937971e557933d401, 83642cbe499ba399329449fb8cd652a0405c0795, 7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 65fbcbed9f64004b953dd9d4182b3fccb8147339, 035e0c7c387d6c99703513c7c00bf37e86538b71]:</summary>
  - @rocket.chat/core-services@0.11.0
  - @rocket.chat/models@1.8.0
  - @rocket.chat/core-typings@7.13.0
  - @rocket.chat/rest-typings@7.13.0
  - @rocket.chat/network-broker@0.2.23
  - @rocket.chat/license@1.1.4
  - @rocket.chat/http-router@7.9.11

  </details>

## 0.0.6-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.2
  - @rocket.chat/rest-typings@7.13.0-rc.2
  - @rocket.chat/license@1.1.4-rc.2
  - @rocket.chat/core-services@0.11.0-rc.2
  - @rocket.chat/http-router@7.9.11-rc.2
  - @rocket.chat/models@1.8.0-rc.2
  - @rocket.chat/network-broker@0.2.23-rc.2

  </details>

## 0.0.6-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.1
  - @rocket.chat/rest-typings@7.13.0-rc.1
  - @rocket.chat/license@1.1.2-rc.1
  - @rocket.chat/core-services@0.11.0-rc.1
  - @rocket.chat/http-router@7.9.9-rc.1
  - @rocket.chat/models@1.8.0-rc.1
  - @rocket.chat/network-broker@0.2.21-rc.1
  </details>

## 0.0.6-rc.0

### Patch Changes

- <details><summary>Updated dependencies [8596daf01ac84864caa63dd937971e557933d401, 83642cbe499ba399329449fb8cd652a0405c0795, 7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 65fbcbed9f64004b953dd9d4182b3fccb8147339, 035e0c7c387d6c99703513c7c00bf37e86538b71]:</summary>
  - @rocket.chat/core-services@0.11.0-rc.0
  - @rocket.chat/models@1.8.0-rc.0
  - @rocket.chat/core-typings@7.13.0-rc.0
  - @rocket.chat/rest-typings@7.13.0-rc.0
  - @rocket.chat/network-broker@0.2.21-rc.0
  - @rocket.chat/license@1.1.2-rc.0
  - @rocket.chat/http-router@7.9.9-rc.0

  </details>

## 0.0.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.2
  - @rocket.chat/rest-typings@7.12.2
  - @rocket.chat/license@1.1.3
  - @rocket.chat/core-services@0.10.6
  - @rocket.chat/http-router@7.9.10
  - @rocket.chat/models@1.7.3
  - @rocket.chat/network-broker@0.2.22

  </details>

## 0.0.4

### Patch Changes

- <details><summary>Updated dependencies [8cbd9bfd0566cbd7d86d8b40ea7d58d6ef382742]:</summary>
  - @rocket.chat/models@1.7.2
  - @rocket.chat/core-services@0.10.5
  - @rocket.chat/core-typings@7.12.1
  - @rocket.chat/rest-typings@7.12.1
  - @rocket.chat/network-broker@0.2.21
  - @rocket.chat/license@1.1.2
  - @rocket.chat/http-router@7.9.9

  </details>

## 0.0.3

### Patch Changes

- <details><summary>Updated dependencies [48d1442a07e860fefd6991c97e94d6a9de345afe, d166e2a1ffba4e59361d5f79e8c376fca5cbf12f, 4ab2b7fdb9314538d45abdf4474ea9d2409799be, fd4f9b2523dae23518561cdcfa8d931f87d8964d]:</summary>
  - @rocket.chat/rest-typings@7.12.0
  - @rocket.chat/core-typings@7.12.0
  - @rocket.chat/core-services@0.10.4
  - @rocket.chat/http-router@7.9.8
  - @rocket.chat/models@1.7.1
  - @rocket.chat/license@1.1.1
  - @rocket.chat/network-broker@0.2.20

  </details>

## 0.0.3-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.4
  - @rocket.chat/rest-typings@7.12.0-rc.4
  - @rocket.chat/license@1.1.1-rc.4
  - @rocket.chat/core-services@0.10.4-rc.4
  - @rocket.chat/http-router@7.9.8-rc.4
  - @rocket.chat/models@1.7.1-rc.4
  - @rocket.chat/network-broker@0.2.20-rc.4

  </details>

## 0.0.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.3
  - @rocket.chat/rest-typings@7.12.0-rc.3
  - @rocket.chat/license@1.1.1-rc.3
  - @rocket.chat/core-services@0.10.4-rc.3
  - @rocket.chat/http-router@7.9.8-rc.3
  - @rocket.chat/models@1.7.1-rc.3
  - @rocket.chat/network-broker@0.2.20-rc.3

  </details>

## 0.0.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.2
  - @rocket.chat/rest-typings@7.12.0-rc.2
  - @rocket.chat/license@1.1.1-rc.2
  - @rocket.chat/core-services@0.10.4-rc.2
  - @rocket.chat/http-router@7.9.8-rc.2
  - @rocket.chat/models@1.7.1-rc.2
  - @rocket.chat/network-broker@0.2.20-rc.2

  </details>

## 0.0.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.1
  - @rocket.chat/rest-typings@7.12.0-rc.1
  - @rocket.chat/license@1.1.1-rc.1
  - @rocket.chat/core-services@0.10.4-rc.1
  - @rocket.chat/http-router@7.9.8-rc.1
  - @rocket.chat/models@1.7.1-rc.1
  - @rocket.chat/network-broker@0.2.20-rc.1

  </details>

## 0.0.3-rc.0

### Patch Changes

- <details><summary>Updated dependencies [48d1442a07e860fefd6991c97e94d6a9de345afe, d166e2a1ffba4e59361d5f79e8c376fca5cbf12f, 4ab2b7fdb9314538d45abdf4474ea9d2409799be, fd4f9b2523dae23518561cdcfa8d931f87d8964d]:</summary>
  - @rocket.chat/rest-typings@7.12.0-rc.0
  - @rocket.chat/core-typings@7.12.0-rc.0
  - @rocket.chat/core-services@0.10.4-rc.0
  - @rocket.chat/http-router@7.9.8-rc.0
  - @rocket.chat/models@1.7.1-rc.0
  - @rocket.chat/license@1.1.1-rc.0
  - @rocket.chat/network-broker@0.2.20-rc.0

  </details>

## 0.0.2

### Patch Changes

- <details><summary>Updated dependencies [c102712222cc18c050f45f9279f8eafcff3e7e8a, d76a5578ed0e14fae2a041c0e09d565b28630d76, 8d2ad40c46334aaf35816e52a3b28dc2ac23ce2d, ba793542644d2b725924c4cef253e7d84bc2ff71, 3e177dbd0b65d70bce8587287ba73b30170eb0f7, c5ee569cc3120bb616001fd78687dbf623a6a504, 00611aceec7f158064863f2e829c5a6698687512, c15a47ee1d55118342d0f0ece7af77f6f41132b7, 3dfb557f723a395bc1e00f2647675968c46656bc, 276c270f34293729182e9ebab61e1ff2c35398fc, b0a4602a4461200b9872b2b073ec56fa55ecb466, 80fbb2eb421253e6066207949eaf2b41871e4428, 90a1759df57814306cbc859409fe041b33db7a39, b74ab6f18ff1343f4835975f663211b005ccc5a1]:</summary>
  - @rocket.chat/models@1.7.0
  - @rocket.chat/rest-typings@7.11.0
  - @rocket.chat/core-services@0.10.3
  - @rocket.chat/core-typings@7.11.0
  - @rocket.chat/license@1.1.0
  - @rocket.chat/http-router@7.9.7
  - @rocket.chat/network-broker@0.2.19

  </details>

## 0.0.2-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.7
  - @rocket.chat/rest-typings@7.11.0-rc.7
  - @rocket.chat/license@1.1.0-rc.7
  - @rocket.chat/core-services@0.10.3-rc.7
  - @rocket.chat/http-router@7.9.7-rc.7
  - @rocket.chat/models@1.7.0-rc.7
  - @rocket.chat/network-broker@0.2.19-rc.7

  </details>

## 0.0.2-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.6
  - @rocket.chat/rest-typings@7.11.0-rc.6
  - @rocket.chat/license@1.1.0-rc.6
  - @rocket.chat/core-services@0.10.2-rc.6
  - @rocket.chat/http-router@7.9.6-rc.6
  - @rocket.chat/models@1.7.0-rc.6
  - @rocket.chat/network-broker@0.2.18-rc.6

  </details>

## 0.0.2-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.5
  - @rocket.chat/rest-typings@7.11.0-rc.5
  - @rocket.chat/license@1.1.0-rc.5
  - @rocket.chat/core-services@0.10.2-rc.5
  - @rocket.chat/http-router@7.9.6-rc.5
  - @rocket.chat/models@1.7.0-rc.5
  - @rocket.chat/network-broker@0.2.18-rc.5

  </details>

## 0.0.2-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.4
  - @rocket.chat/rest-typings@7.11.0-rc.4
  - @rocket.chat/license@1.1.0-rc.4
  - @rocket.chat/core-services@0.10.2-rc.4
  - @rocket.chat/http-router@7.9.6-rc.4
  - @rocket.chat/models@1.7.0-rc.4
  - @rocket.chat/network-broker@0.2.18-rc.4

  </details>

## 0.0.2-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.3
  - @rocket.chat/rest-typings@7.11.0-rc.3
  - @rocket.chat/license@1.1.0-rc.3
  - @rocket.chat/core-services@0.10.2-rc.3
  - @rocket.chat/http-router@7.9.6-rc.3
  - @rocket.chat/models@1.7.0-rc.3
  - @rocket.chat/network-broker@0.2.18-rc.3

  </details>

## 0.0.2-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.2
  - @rocket.chat/rest-typings@7.11.0-rc.2
  - @rocket.chat/license@1.1.0-rc.2
  - @rocket.chat/core-services@0.10.1-rc.2
  - @rocket.chat/http-router@7.9.5-rc.2
  - @rocket.chat/models@1.7.0-rc.2
  - @rocket.chat/network-broker@0.2.17-rc.2

  </details>

## 0.0.2-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.1
  - @rocket.chat/rest-typings@7.11.0-rc.1
  - @rocket.chat/license@1.1.0-rc.1
  - @rocket.chat/core-services@0.10.1-rc.1
  - @rocket.chat/http-router@7.9.5-rc.1
  - @rocket.chat/models@1.7.0-rc.1
  - @rocket.chat/network-broker@0.2.17-rc.1

  </details>

## 0.0.2-rc.0

### Patch Changes

- <details><summary>Updated dependencies [c102712222cc18c050f45f9279f8eafcff3e7e8a, d76a5578ed0e14fae2a041c0e09d565b28630d76, 8d2ad40c46334aaf35816e52a3b28dc2ac23ce2d, ba793542644d2b725924c4cef253e7d84bc2ff71, 3e177dbd0b65d70bce8587287ba73b30170eb0f7, c5ee569cc3120bb616001fd78687dbf623a6a504, 00611aceec7f158064863f2e829c5a6698687512, c15a47ee1d55118342d0f0ece7af77f6f41132b7, 3dfb557f723a395bc1e00f2647675968c46656bc, 276c270f34293729182e9ebab61e1ff2c35398fc, b0a4602a4461200b9872b2b073ec56fa55ecb466, 80fbb2eb421253e6066207949eaf2b41871e4428, 90a1759df57814306cbc859409fe041b33db7a39, b74ab6f18ff1343f4835975f663211b005ccc5a1]:</summary>
  - @rocket.chat/models@1.7.0-rc.0
  - @rocket.chat/rest-typings@7.11.0-rc.0
  - @rocket.chat/core-services@0.10.1-rc.0
  - @rocket.chat/core-typings@7.11.0-rc.0
  - @rocket.chat/license@1.1.0-rc.0
  - @rocket.chat/http-router@7.9.5-rc.0
  - @rocket.chat/network-broker@0.2.17-rc.0

  </details>

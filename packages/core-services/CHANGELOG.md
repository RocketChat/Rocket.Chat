# @rocket.chat/core-services

## 1.2.0-rc.0

### Minor Changes

- ([#42724](https://github.com/RocketChat/Rocket.Chat/pull/42724)) Adds native video calls in Matrix-federated rooms: with `Federation_Service_MatrixRTC_Enabled` on, members of every homeserver in the room join the same call, each publishing on their own server's LiveKit, and Rocket.Chat and Element Call users see and hear each other, including raised hands and reactions

### Patch Changes

- <details><summary>Updated dependencies [066790ffb8e5bef4b5d04280411056a52c3af1f9, 40cac0206778fe60a356714d17a154d64ec5b94e, 40cac0206778fe60a356714d17a154d64ec5b94e, 6c5a39f8653ab7103b67b890b119199697a84cb7, 5ce096236dc797e68367d426f381c7ed44a64d5d, 2827cd1eaffbb599345eb6c86221e23426aa9feb, 746fc6fe81a3e3654fac431b15871b41ce9b179c, 24f831aa75989d0a3c45ea6391bcf87b6f371f6d, 58815c925c28e14d63c570151e12472053ac8339, 82f01ad1a303a877af8a0cb932479231edc42485, 65872262bb2e868a9bdfe522d01e6774b4cca308, 10f0d269e6706274a21650d21cddbaad822c44b6, 54acc30540137cabee6079ae7b19e856e44f796e, f8b6c3513b2bb86d6ad75b515b718e91726469f7, 245ac5d154089859e2b1e890b10e2a07a3e007ff, 0d2f4e862843560b353490231c33fe800e1cd711, d24d8e4a58ae65cc7362ffdb83596657a9aa352b, 94ecba685551918b25379bd883f0aeaaf7f61c06, fbac094870e9b11e2806a7354b0496870a04260a, 472e418956be74122052f18f5e6eac80131e8547, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, b29f22ee7706e1296f86cd064bcc31098893d44d, ba1d9c409e0cdbcf538b7cc58ccf973ea3b0bbf9, 21c641fc23169830ff923a19268b1d896208a46d, 4d7af265bca4f32696003fce30f361e85ddc84c0]:</summary>
  - @rocket.chat/core-typings@9.2.0-rc.0
  - @rocket.chat/rest-typings@9.2.0-rc.0
  - @rocket.chat/http-router@7.10.0-rc.0
  - @rocket.chat/models@3.2.0-rc.0
  - @rocket.chat/icons@0.54.0-rc.0
  - @rocket.chat/message-parser@0.33.2-rc.0
  - @rocket.chat/ui-kit@4.0.0-rc.0

  </details>

## 1.1.0

### Minor Changes

- ([#41943](https://github.com/RocketChat/Rocket.Chat/pull/41943)) Adds a server-to-server Outlook integration: administrators configure one Exchange connection, through Microsoft Graph or on-premises EWS, instead of each user signing in from the desktop app. Calendars sync on the server and reach web, mobile and desktop alike, with contact sync following on the same connection.

### Patch Changes

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Rejects incoming federated events over the Matrix limits (more than 20 `prev_events`, more than 10 `auth_events`, or larger than 64 KiB) before validating them, so oversized events are cheap to refuse and no longer produce unbounded log lines

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Fixes rooms joined from a federated invite showing up as a DM named after the inviter instead of under the room's name, when the inviting homeserver (such as tuwunel) sends the invite without `unsigned` data

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Fixes messages sent to a federated room failing for good with "Unable to process event, we don't have complete state yet" after joining it, when the remote server delivered the join while the room's history was still being fetched

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Fixes federated events, such as a remote user joining, being permanently rejected when they arrive before the events that authorize them; the missing events are now fetched from the sending server and the event is processed once they are stored

- <details><summary>Updated dependencies [9a6c98b451d84dd15d9cf7b628641b7bbb5924d1, 183bca8af1fc26ab280120fef087f72f92982302, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, ea30eb21dba8e27ed7b2899190942095506d35b4, 1cb836204af9f9e59b64db1dba9df53836e927a0, 46cba6391140d334aecbe764a0fc3341feb27ce9, 17b9f5a0a07f83c42e4b198c38a6bf2fc9d5589e, be88a0ba4a3a72f9a606f054d5c2d051650140ee, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, e6ba4ca30f3b4352101f0aa35960c1d106363a55, b096d6a2fbdabccbabc62b03d662c45f68d2e076, 25a232e58bd49fa2cbad86f13a8e935c0a703170, fe0c8f942f64643988f6f0a089c4402fcdb5a55b, c5122522318b69d930199043b89ce2aadcbf51ae, 42f9f7efa463480e5168ff054a66f9c086bbf809, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/models@3.1.0
  - @rocket.chat/icons@0.53.0
  - @rocket.chat/core-typings@9.1.0
  - @rocket.chat/rest-typings@9.1.0
  - @rocket.chat/media-signaling@1.5.0
  - @rocket.chat/message-parser@0.33.1
  - @rocket.chat/ui-kit@3.0.0
  - @rocket.chat/http-router@7.9.26

  </details>

## 1.1.0-rc.0

### Minor Changes

- ([#41943](https://github.com/RocketChat/Rocket.Chat/pull/41943)) Adds a server-to-server Outlook integration: administrators configure one Exchange connection, through Microsoft Graph or on-premises EWS, instead of each user signing in from the desktop app. Calendars sync on the server and reach web, mobile and desktop alike, with contact sync following on the same connection.

### Patch Changes

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Rejects incoming federated events over the Matrix limits (more than 20 `prev_events`, more than 10 `auth_events`, or larger than 64 KiB) before validating them, so oversized events are cheap to refuse and no longer produce unbounded log lines

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Fixes rooms joined from a federated invite showing up as a DM named after the inviter instead of under the room's name, when the inviting homeserver (such as tuwunel) sends the invite without `unsigned` data

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Fixes messages sent to a federated room failing for good with "Unable to process event, we don't have complete state yet" after joining it, when the remote server delivered the join while the room's history was still being fetched

- ([#43738](https://github.com/RocketChat/Rocket.Chat/pull/43738)) Fixes federated events, such as a remote user joining, being permanently rejected when they arrive before the events that authorize them; the missing events are now fetched from the sending server and the event is processed once they are stored

- <details><summary>Updated dependencies [9a6c98b451d84dd15d9cf7b628641b7bbb5924d1, 183bca8af1fc26ab280120fef087f72f92982302, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, ea30eb21dba8e27ed7b2899190942095506d35b4, 1cb836204af9f9e59b64db1dba9df53836e927a0, 46cba6391140d334aecbe764a0fc3341feb27ce9, 17b9f5a0a07f83c42e4b198c38a6bf2fc9d5589e, be88a0ba4a3a72f9a606f054d5c2d051650140ee, fb49d8906cdd4d36825b87ae7d6cf962647c12e6, b096d6a2fbdabccbabc62b03d662c45f68d2e076, 25a232e58bd49fa2cbad86f13a8e935c0a703170, fe0c8f942f64643988f6f0a089c4402fcdb5a55b, c5122522318b69d930199043b89ce2aadcbf51ae, 42f9f7efa463480e5168ff054a66f9c086bbf809, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/models@3.1.0-rc.0
  - @rocket.chat/icons@0.53.0-rc.0
  - @rocket.chat/core-typings@9.1.0-rc.0
  - @rocket.chat/rest-typings@9.1.0-rc.0
  - @rocket.chat/media-signaling@1.5.0-rc.0
  - @rocket.chat/message-parser@0.33.1-rc.0
  - @rocket.chat/ui-kit@3.0.0-rc.0
  - @rocket.chat/http-router@7.9.26-rc.0

  </details>

## 1.0.0

### Major Changes

- ([#41948](https://github.com/RocketChat/Rocket.Chat/pull/41948)) Removes the deprecated `query` and `fields` REST API parameters, along with the `ALLOW_UNSAFE_QUERY_AND_FIELDS_API_PARAMS` environment variable that re-enabled them. Deprecated in 6.3.0 and disabled by default since 7.0.0, they let callers run raw MongoDB queries and projections against the database.

  Endpoints that validate their query string now reject both with `400 error-invalid-params` instead of ignoring them; the few without validation keep accepting and ignoring them. `users.create` likewise rejects a `fields` property in its body. `channels.online` and `groups.online` now require `_id`. On `users.list`, fields outside the default projection — `customFields`, `utcOffset`, `nickname`, `bio`, `statusText`, `federated` and `freeSwitchExtension` — are no longer reachable in bulk; use `users.info` instead. Callers should move to the dedicated filter parameters each endpoint exposes, such as `name`, `type`, `_id` and `text`.

- ([#41908](https://github.com/RocketChat/Rocket.Chat/pull/41908)) Removes the deprecated `checkFederationConfiguration` Meteor method, which verified the configuration of the no-longer-supported Matrix bridge federation.

- ([#41940](https://github.com/RocketChat/Rocket.Chat/pull/41940)) Removes dead code left behind by the old Matrix bridge federation: the `Federation`/`FederationEE` service proxies and `IFederationService`/`IFederationServiceEE` interfaces (no service implemented them anymore), the never-implemented `/v1/federation/*` REST endpoint typings (`searchPublicRooms`, `joinExternalPublicRoom`, `listServersByUser`, `addServerByUser`, `removeServerByUser`), the listener-less `federation.userRoleChanged` event, unused federation v1 statistics fields and types, the old two-server federation E2E test suite, and orphaned translation keys.

### Minor Changes

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Adds workspace-wide ABAC enforcement. Turning on **Enforce ABAC across all workspace rooms** locks every public channel and discussion, and every private channel and team that has no ABAC attributes or is missing one listed in **Attributes required in all ABAC rooms**. Nobody can post in a locked room or be added to one, and a callout in place of the composer explains why. Direct messages, Omnichannel conversations and federated rooms are never locked.

  While enforcement is on, new non-federated public channels, discussions, and private rooms without the required attributes cannot be created, and **Discussion > Enable** is switched off, then restored to its earlier value when enforcement ends. Removing the ABAC license turns enforcement off, and switching the attribute store clears the required attributes. `GET /v1/abac/attributes.listKeys` lists the keys available for the required attributes, and `GET /v1/rooms.info` returns `abacRequiredAttributes` while enforcement is on.

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Adds the **Edit room ABAC attributes** permission, scoped to a room and held by administrators and room owners by default. In private channels and teams that carry attributes or are locked by enforcement, its holders and ABAC administrators get an **Attribute-based access control** panel to view and change the room's attributes, and a locked room offers them **Manage attributes** in place of the composer. Before anything is saved, this panel and editing a room in **Administration > ABAC > Rooms** preview which members lose or keep access.

  With the local Policy Decision Point and **Restrict room creators and editors to attributes they hold** on, the default, holders can only add values they hold. While enforcement is on and attributes are required, they cannot remove a required attribute or every attribute. ABAC administrators are not restricted by either rule. `POST /v1/abac/rooms/:rid/attributes` accepts an empty set to clear a room, and `attributes.listAssignable` and `rooms.evaluateMembership` accept a room id. With Virtru, an attribute change by a user also removes members whose access cannot be decided.

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Allows private rooms and teams to be created with ABAC attributes. **Create channel** and **Create team** get an **ABAC managed** option that walks the user through choosing attributes and previewing which members will be added, and `groups.create` and `teams.create` accept an `abacAttributes` map. This requires the new **Create ABAC-managed rooms** permission, granted to users by default, and every such room is recorded in the ABAC audit log.

  Users can only assign values they hold, or, with Virtru, values Virtru entitles them to. Members who do not qualify are not added and are listed in `skippedMembers`. While enforcement is on, new private channels and teams must be ABAC-managed and carry the workspace's required attributes.

  Adds `GET /v1/abac/attributes.listAssignable` and `POST /v1/abac/rooms.evaluateMembership`. Apps with room write access and the new `abac.write` permission can create attributed private rooms under the same rules, and the audit log names the app.

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Removes a room's ABAC attributes when it is converted to a team, when a team is converted to a channel (the team's own room only), and when it is moved into a team; moving a room out of a team keeps them. The removal applies whether ABAC is enabled or not, is recorded in the audit log, and leaves the room locked while ABAC enforcement is on. The UI warns before each of these actions, and before making an ABAC-managed room or team public while ABAC is disabled.

  While ABAC is enabled, `POST /v1/teams.update` now refuses to make an ABAC-managed team public with `error-action-not-allowed`, as **Edit team** does, and the **Private** toggle is disabled for ABAC-managed rooms.

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Allows default and team default rooms to carry ABAC attributes. Assigning attributes to a default room, making an ABAC room a default and making an attributed team channel a team default no longer return `error-cannot-convert-default-room-to-abac`, `error-action-not-allowed` or `error-room-is-abac-managed`. With ABAC enabled, new users, team joins and new team defaults only add members to the attributed rooms they qualify for, and skip rooms locked by enforcement.

  `/invite-all-to` and `/invite-all-from` likewise add only the members an ABAC-managed room allows and name the ones they skipped, instead of failing on the first refusal. A locked target room, or one whose access cannot be decided, is refused and nobody is added.

- ([#42050](https://github.com/RocketChat/Rocket.Chat/pull/42050)) Adds admin control over user status (Enterprise only): from **Administration > Status and presence**, or while editing a user, an admin can turn someone's status off or hide it from chosen people, and a **Show status** setting turns status off for the whole workspace. A user whose status is turned off always appears offline and can no longer change it; a user who is only hidden from chosen people keeps control of their own status. The feature is off by default, behind the new **Manage user status** setting.

- ([#42501](https://github.com/RocketChat/Rocket.Chat/pull/42501)) Adds a native XMPP server (Enterprise, federation module) that federates directly with other XMPP servers over server-to-server connections. Rocket.Chat users can message any XMPP address, exchange presence with remote contacts, and join rooms on remote servers; remote XMPP users can join dedicated XMPP rooms hosted by Rocket.Chat. It runs as the `xmpp-server-service` microservice and is configured under **Administration → Settings → Federation → XMPP Server (Native)**.

### Patch Changes

- ([#41382](https://github.com/RocketChat/Rocket.Chat/pull/41382)) Indexes the push token string by storing each token as a flat `tokenValue`/`tokenType` pair, with VoIP tokens now kept in their own document instead of as an extra field on the device token. Changes the `POST /v1/push.token` response to return flat `tokenValue` and `tokenType` fields instead of the nested `token` object.

- ([#42415](https://github.com/RocketChat/Rocket.Chat/pull/42415)) Fixes local users' typing indicators never being sent to federated rooms in microservices deployments.

- ([#42927](https://github.com/RocketChat/Rocket.Chat/pull/42927)) Changes the room version of newly created federated rooms from 10 to 11; existing rooms keep their version

- ([#42927](https://github.com/RocketChat/Rocket.Chat/pull/42927)) Fixes message edits and deletions received from federated rooms being applied without first checking them against the Matrix rules for edits and redactions

- Fixes federated requests being rejected when the remote server sends unquoted parameters in its `X-Matrix` authorization header

- ([#42415](https://github.com/RocketChat/Rocket.Chat/pull/42415)) Fixes real-time updates emitted by the main Rocket.Chat process never reaching clients in microservices deployments, such as canned response changes, import progress, integration history clearing and typing indicators from apps, and stops the DDP Streamer service from delivering typing and other client-sent events twice to clients on the same instance and back to their sender.

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 687d88ff58975ac7d21ec059a0d151dcb75d8bd6, 12f0c0a9d48ded61bd12ba2e3dcee7b3d877e860, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 0285f08c086dae6beb0f1365a85f522fb4818435, 3dcddc61941c7896bc750220220cc7d5b72b9b46, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, c9aa43916295df79a799e53b8e09c58011991a97, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, c9aa43916295df79a799e53b8e09c58011991a97, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, 9e401e55fbd71b95dc7c4b273024219ce2564856, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 4c152661022d34bfbe9bf78811eac286a31c47a5, bb69cb6c2e190cc3dffe33c3970f0e7c706d24a1, cc5554d63e7341925dd7fd5844d77bd51834b572, 2559423eb2c897c5f1fe8c968c02380009a97df9, a838cc5af0652f59d0ab30aa1a488abded0622b1, eaf5cedcce9f8e800415b4c49bce242f661462ea, 9a520fcd54321e154374182698c825aa09e87cc7, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, 40243c4ba0ed19120a571d37883aec203af1b747, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, eb808dd70cfbd41a127d8655c62a21c4658fd2c0, bff76c34b21caddbc316d69b62fac858a73d7164, 61bdf0d5afb6714ea3cef087758f1d0eb3bfef45, c3e4da2025942803ddcf19f5298fe707e37bf9c4, a39b03fe5c248079365162e31994e1dece63e7c2, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, bb586dc723b3dccdf725d28f530b28cfa857020a, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 23698f9d08d34d3c145f116b5303b542e8342f9e, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, e1070288debfecc5e49e118c3dc535f95936281f, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, 6c23db12912236374f41ae8f43ca7409b7b8b56c, 5feb08c8d83883c4142fda5d98cd1e1435d5d3b8]:</summary>
  - @rocket.chat/core-typings@9.0.0
  - @rocket.chat/rest-typings@9.0.0
  - @rocket.chat/models@3.0.0
  - @rocket.chat/icons@0.52.0
  - @rocket.chat/message-parser@0.33.0
  - @rocket.chat/ui-kit@2.0.0
  - @rocket.chat/media-signaling@1.4.0
  - @rocket.chat/http-router@7.9.25

  </details>

## 1.0.0-rc.1

### Patch Changes

- Fixes federated requests being rejected when the remote server sends unquoted parameters in its `X-Matrix` authorization header

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@9.0.0-rc.6
  - @rocket.chat/rest-typings@9.0.0-rc.6

  </details>

## 1.0.0-rc.0

### Major Changes

- ([#41948](https://github.com/RocketChat/Rocket.Chat/pull/41948)) Removes the deprecated `query` and `fields` REST API parameters, along with the `ALLOW_UNSAFE_QUERY_AND_FIELDS_API_PARAMS` environment variable that re-enabled them. Deprecated in 6.3.0 and disabled by default since 7.0.0, they let callers run raw MongoDB queries and projections against the database.

  Endpoints that validate their query string now reject both with `400 error-invalid-params` instead of ignoring them; the few without validation keep accepting and ignoring them. `users.create` likewise rejects a `fields` property in its body. `channels.online` and `groups.online` now require `_id`. On `users.list`, fields outside the default projection — `customFields`, `utcOffset`, `nickname`, `bio`, `statusText`, `federated` and `freeSwitchExtension` — are no longer reachable in bulk; use `users.info` instead. Callers should move to the dedicated filter parameters each endpoint exposes, such as `name`, `type`, `_id` and `text`.

- ([#41908](https://github.com/RocketChat/Rocket.Chat/pull/41908)) Removes the deprecated `checkFederationConfiguration` Meteor method, which verified the configuration of the no-longer-supported Matrix bridge federation.

- ([#41940](https://github.com/RocketChat/Rocket.Chat/pull/41940)) Removes dead code left behind by the old Matrix bridge federation: the `Federation`/`FederationEE` service proxies and `IFederationService`/`IFederationServiceEE` interfaces (no service implemented them anymore), the never-implemented `/v1/federation/*` REST endpoint typings (`searchPublicRooms`, `joinExternalPublicRoom`, `listServersByUser`, `addServerByUser`, `removeServerByUser`), the listener-less `federation.userRoleChanged` event, unused federation v1 statistics fields and types, the old two-server federation E2E test suite, and orphaned translation keys.

### Minor Changes

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Adds workspace-wide ABAC enforcement. Turning on **Enforce ABAC across all workspace rooms** locks every public channel and discussion, and every private channel and team that has no ABAC attributes or is missing one listed in **Attributes required in all ABAC rooms**. Nobody can post in a locked room or be added to one, and a callout in place of the composer explains why. Direct messages, Omnichannel conversations and federated rooms are never locked.

  While enforcement is on, new non-federated public channels, discussions, and private rooms without the required attributes cannot be created, and **Discussion > Enable** is switched off, then restored to its earlier value when enforcement ends. Removing the ABAC license turns enforcement off, and switching the attribute store clears the required attributes. `GET /v1/abac/attributes.listKeys` lists the keys available for the required attributes, and `GET /v1/rooms.info` returns `abacRequiredAttributes` while enforcement is on.

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Adds the **Edit room ABAC attributes** permission, scoped to a room and held by administrators and room owners by default. In private channels and teams that carry attributes or are locked by enforcement, its holders and ABAC administrators get an **Attribute-based access control** panel to view and change the room's attributes, and a locked room offers them **Manage attributes** in place of the composer. Before anything is saved, this panel and editing a room in **Administration > ABAC > Rooms** preview which members lose or keep access.

  With the local Policy Decision Point and **Restrict room creators and editors to attributes they hold** on, the default, holders can only add values they hold. While enforcement is on and attributes are required, they cannot remove a required attribute or every attribute. ABAC administrators are not restricted by either rule. `POST /v1/abac/rooms/:rid/attributes` accepts an empty set to clear a room, and `attributes.listAssignable` and `rooms.evaluateMembership` accept a room id. With Virtru, an attribute change by a user also removes members whose access cannot be decided.

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Allows private rooms and teams to be created with ABAC attributes. **Create channel** and **Create team** get an **ABAC managed** option that walks the user through choosing attributes and previewing which members will be added, and `groups.create` and `teams.create` accept an `abacAttributes` map. This requires the new **Create ABAC-managed rooms** permission, granted to users by default, and every such room is recorded in the ABAC audit log.

  Users can only assign values they hold, or, with Virtru, values Virtru entitles them to. Members who do not qualify are not added and are listed in `skippedMembers`. While enforcement is on, new private channels and teams must be ABAC-managed and carry the workspace's required attributes.

  Adds `GET /v1/abac/attributes.listAssignable` and `POST /v1/abac/rooms.evaluateMembership`. Apps with room write access and the new `abac.write` permission can create attributed private rooms under the same rules, and the audit log names the app.

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Removes a room's ABAC attributes when it is converted to a team, when a team is converted to a channel (the team's own room only), and when it is moved into a team; moving a room out of a team keeps them. The removal applies whether ABAC is enabled or not, is recorded in the audit log, and leaves the room locked while ABAC enforcement is on. The UI warns before each of these actions, and before making an ABAC-managed room or team public while ABAC is disabled.

  While ABAC is enabled, `POST /v1/teams.update` now refuses to make an ABAC-managed team public with `error-action-not-allowed`, as **Edit team** does, and the **Private** toggle is disabled for ABAC-managed rooms.

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Allows default and team default rooms to carry ABAC attributes. Assigning attributes to a default room, making an ABAC room a default and making an attributed team channel a team default no longer return `error-cannot-convert-default-room-to-abac`, `error-action-not-allowed` or `error-room-is-abac-managed`. With ABAC enabled, new users, team joins and new team defaults only add members to the attributed rooms they qualify for, and skip rooms locked by enforcement.

  `/invite-all-to` and `/invite-all-from` likewise add only the members an ABAC-managed room allows and name the ones they skipped, instead of failing on the first refusal. A locked target room, or one whose access cannot be decided, is refused and nobody is added.

- ([#42050](https://github.com/RocketChat/Rocket.Chat/pull/42050)) Adds admin control over user status (Enterprise only): from **Administration > Status and presence**, or while editing a user, an admin can turn someone's status off or hide it from chosen people, and a **Show status** setting turns status off for the whole workspace. A user whose status is turned off always appears offline and can no longer change it; a user who is only hidden from chosen people keeps control of their own status. The feature is off by default, behind the new **Manage user status** setting.

- ([#42501](https://github.com/RocketChat/Rocket.Chat/pull/42501)) Adds a native XMPP server (Enterprise, federation module) that federates directly with other XMPP servers over server-to-server connections. Rocket.Chat users can message any XMPP address, exchange presence with remote contacts, and join rooms on remote servers; remote XMPP users can join dedicated XMPP rooms hosted by Rocket.Chat. It runs as the `xmpp-server-service` microservice and is configured under **Administration → Settings → Federation → XMPP Server (Native)**.

### Patch Changes

- ([#41382](https://github.com/RocketChat/Rocket.Chat/pull/41382)) Indexes the push token string by storing each token as a flat `tokenValue`/`tokenType` pair, with VoIP tokens now kept in their own document instead of as an extra field on the device token. Changes the `POST /v1/push.token` response to return flat `tokenValue` and `tokenType` fields instead of the nested `token` object.

- ([#42415](https://github.com/RocketChat/Rocket.Chat/pull/42415)) Fixes local users' typing indicators never being sent to federated rooms in microservices deployments.

- ([#42927](https://github.com/RocketChat/Rocket.Chat/pull/42927)) Changes the room version of newly created federated rooms from 10 to 11; existing rooms keep their version

- ([#42927](https://github.com/RocketChat/Rocket.Chat/pull/42927)) Fixes message edits and deletions received from federated rooms being applied without first checking them against the Matrix rules for edits and redactions

- ([#42415](https://github.com/RocketChat/Rocket.Chat/pull/42415)) Fixes real-time updates emitted by the main Rocket.Chat process never reaching clients in microservices deployments, such as canned response changes, import progress, integration history clearing and typing indicators from apps, and stops the DDP Streamer service from delivering typing and other client-sent events twice to clients on the same instance and back to their sender.

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 12f0c0a9d48ded61bd12ba2e3dcee7b3d877e860, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 0285f08c086dae6beb0f1365a85f522fb4818435, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, c9aa43916295df79a799e53b8e09c58011991a97, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, c9aa43916295df79a799e53b8e09c58011991a97, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, 9e401e55fbd71b95dc7c4b273024219ce2564856, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, bb69cb6c2e190cc3dffe33c3970f0e7c706d24a1, cc5554d63e7341925dd7fd5844d77bd51834b572, 2559423eb2c897c5f1fe8c968c02380009a97df9, a838cc5af0652f59d0ab30aa1a488abded0622b1, eaf5cedcce9f8e800415b4c49bce242f661462ea, 9a520fcd54321e154374182698c825aa09e87cc7, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, 40243c4ba0ed19120a571d37883aec203af1b747, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, eb808dd70cfbd41a127d8655c62a21c4658fd2c0, 61bdf0d5afb6714ea3cef087758f1d0eb3bfef45, c3e4da2025942803ddcf19f5298fe707e37bf9c4, a39b03fe5c248079365162e31994e1dece63e7c2, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, bb586dc723b3dccdf725d28f530b28cfa857020a, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, ec12f66a28435f99fbce9cbb00ef49193f5b0d34, 23698f9d08d34d3c145f116b5303b542e8342f9e, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, e1070288debfecc5e49e118c3dc535f95936281f, 9dfedc72439d12f5d2985b9dd54daccd97e11e74, 6c23db12912236374f41ae8f43ca7409b7b8b56c, 5feb08c8d83883c4142fda5d98cd1e1435d5d3b8]:</summary>
  - @rocket.chat/core-typings@9.0.0-rc.0
  - @rocket.chat/rest-typings@9.0.0-rc.0
  - @rocket.chat/models@3.0.0-rc.0
  - @rocket.chat/icons@0.52.0-rc.0
  - @rocket.chat/message-parser@0.33.0-rc.0
  - @rocket.chat/ui-kit@2.0.0-rc.0
  - @rocket.chat/media-signaling@1.4.0-rc.0
  - @rocket.chat/http-router@7.9.25-rc.0

  </details>

## 0.17.0

### Minor Changes

- ([#42102](https://github.com/RocketChat/Rocket.Chat/pull/42102)) Adds hybrid retrieval to AI Search. A single search balance setting decides how much semantic retrieval contributes relative to keyword search, so a workspace can find messages by meaning without losing exact matches on error codes, ticket ids or function names. An optional recency boost, disabled by default, promotes newer messages after relevance ranking.

- ([#41657](https://github.com/RocketChat/Rocket.Chat/pull/41657)) Gives a video conference a chat that outlives it, and a window of its own to hold both — behind a new Premium setting, **`VideoConf_Conference_Window_Enabled`**, which is **off by default**.

  Nothing below happens until an administrator turns that setting on. With it off, calls behave exactly as they did before: the provider's own page opens in a tab, an incoming call is a popup over the screen, a direct call rings from the room and waits there, and no new request is made of the server. The setting is also independent of `VideoConf_Enable_Persistent_Chat`, which keeps meaning only what it always meant — a discussion or thread per call — so a workspace already running persistent chat sees no change either until the new setting is turned on.

  With it on:

  Joining a conference opens a dedicated call window at `/conference/:id` — the provider's call beside the conference's chat, with the people on the call in a panel of their own — instead of handing the user off to the provider's page. A preflight screen opens first: it is where the camera and microphone are chosen, where whoever started a group call can name it, and where confirming is what actually creates the call, so a call nobody confirmed leaves no message, no ring and no history behind. Closing the window reports leaving, and a call nobody is left in ends by itself.

  Where a call's chat lives becomes a choice. `VideoConf_Persistent_Chat_Mode`, editable only with both the call window and persistent chat on, either puts the chat in a thread off the call's message — listed under the call's name — or leaves it in the room, with the discussion per call that persistent chat has always created. The thread is Rocket.Chat's own chat panel rather than anything the provider supplies, so it applies whoever runs the media, an iframed provider included. Turning the window off puts the answer back to the discussion whatever the mode was left at, so a workspace already running persistent chat is left exactly where it was.

  Adding someone to a conference makes them a member of the **conference** rather than putting them in a room. Membership authorizes joining the call alongside room access, so a person from outside the conference's room can join without being handed the room's history — and whether they can read the chat becomes a separate question, surfaced once it matters with a choice of how to resolve it: bring them into the room, or move the chat to a discussion. `video-conference.info` reports the members who can't read it and `POST /v1/video-conference.share-chat` applies the remedy; `video-conference.add-participants` takes the call and the usernames to add, and returns the ids it added.

  An incoming call is no longer a popup demanding an answer. It is the first item of a list of the calls running now — behind a navigation-bar button — where it can be accepted, turned down, or silenced and left ringing while the user finishes what they were doing. That list is also how a call is reached when its ring was missed entirely, which a one-shot ring in a room of more than ten people always is (`GET /v1/video-conference.joinable`).

  Conferences appear in the personal Call History from the moment they start, as `ongoing`, settling per member into `ended` or `not-answered` when the call stops — so a call that was declined or never answered is still in the log, and still joinable from it. The room's own call list stops counting members who were added but never joined.

  New endpoints: `video-conference.decline` (recorded against the caller's own membership, never ending the call for anyone else), `.leave`, `.ring` (to try someone again — a ring is one-shot, so there was previously no second attempt), `.rename` and `.share-chat`. A single `video-conference.updated` stream event tells an open call window that the conference it is showing has changed.

### Patch Changes

- ([#41910](https://github.com/RocketChat/Rocket.Chat/pull/41910)) Fixes federated typing indicators being dropped, or attributed to the wrong person, when `UI_Use_Real_Name` is enabled

- <details><summary>Updated dependencies [3e51ba30e3d48a418adb3bfa1bd41fa69cf636e9, 75e5b937aab6f6884df522af9e4aee2b6463fdfd, e7fd972c86b04b8cf80e7be8ec825f176939203b, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 38ea6ba80fd0e8d7c41a44278d54703b5d70da56, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 7d7a5c403e175df889afe303c34b9154c4ad6d70, 2f18297792c973da326be7253f497d239ea6f2b0, 4be043d9356fd50d2e3e1b585008368f90e95505, 781a3bccc16378284afabae87abf11897c6e1013, b263243745917337314259cf987c0e989cf0cdc9, 4be043d9356fd50d2e3e1b585008368f90e95505, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 6b7ce0cc0f32cda7a78b91effaff5fc02aab4340, 37faaa89ad1b4b721d6054e40a91327bd8140525, 4964afe2dd4301ae02ba0299231fc946920837b9]:</summary>
  - @rocket.chat/media-signaling@1.3.0
  - @rocket.chat/models@2.6.0
  - @rocket.chat/core-typings@8.9.0
  - @rocket.chat/rest-typings@8.9.0
  - @rocket.chat/ui-kit@1.2.0
  - @rocket.chat/http-router@7.9.24

  </details>

## 0.17.0-rc.0

### Minor Changes

- ([#42102](https://github.com/RocketChat/Rocket.Chat/pull/42102)) Adds hybrid retrieval to AI Search. A single search balance setting decides how much semantic retrieval contributes relative to keyword search, so a workspace can find messages by meaning without losing exact matches on error codes, ticket ids or function names. An optional recency boost, disabled by default, promotes newer messages after relevance ranking.

- ([#41657](https://github.com/RocketChat/Rocket.Chat/pull/41657)) Gives a video conference a chat that outlives it, and a window of its own to hold both — behind a new Premium setting, **`VideoConf_Conference_Window_Enabled`**, which is **off by default**.

  Nothing below happens until an administrator turns that setting on. With it off, calls behave exactly as they did before: the provider's own page opens in a tab, an incoming call is a popup over the screen, a direct call rings from the room and waits there, and no new request is made of the server. The setting is also independent of `VideoConf_Enable_Persistent_Chat`, which keeps meaning only what it always meant — a discussion or thread per call — so a workspace already running persistent chat sees no change either until the new setting is turned on.

  With it on:

  Joining a conference opens a dedicated call window at `/conference/:id` — the provider's call beside the conference's chat, with the people on the call in a panel of their own — instead of handing the user off to the provider's page. A preflight screen opens first: it is where the camera and microphone are chosen, where whoever started a group call can name it, and where confirming is what actually creates the call, so a call nobody confirmed leaves no message, no ring and no history behind. Closing the window reports leaving, and a call nobody is left in ends by itself.

  Where a call's chat lives becomes a choice. `VideoConf_Persistent_Chat_Mode`, editable only with both the call window and persistent chat on, either puts the chat in a thread off the call's message — listed under the call's name — or leaves it in the room, with the discussion per call that persistent chat has always created. The thread is Rocket.Chat's own chat panel rather than anything the provider supplies, so it applies whoever runs the media, an iframed provider included. Turning the window off puts the answer back to the discussion whatever the mode was left at, so a workspace already running persistent chat is left exactly where it was.

  Adding someone to a conference makes them a member of the **conference** rather than putting them in a room. Membership authorizes joining the call alongside room access, so a person from outside the conference's room can join without being handed the room's history — and whether they can read the chat becomes a separate question, surfaced once it matters with a choice of how to resolve it: bring them into the room, or move the chat to a discussion. `video-conference.info` reports the members who can't read it and `POST /v1/video-conference.share-chat` applies the remedy; `video-conference.add-participants` takes the call and the usernames to add, and returns the ids it added.

  An incoming call is no longer a popup demanding an answer. It is the first item of a list of the calls running now — behind a navigation-bar button — where it can be accepted, turned down, or silenced and left ringing while the user finishes what they were doing. That list is also how a call is reached when its ring was missed entirely, which a one-shot ring in a room of more than ten people always is (`GET /v1/video-conference.joinable`).

  Conferences appear in the personal Call History from the moment they start, as `ongoing`, settling per member into `ended` or `not-answered` when the call stops — so a call that was declined or never answered is still in the log, and still joinable from it. The room's own call list stops counting members who were added but never joined.

  New endpoints: `video-conference.decline` (recorded against the caller's own membership, never ending the call for anyone else), `.leave`, `.ring` (to try someone again — a ring is one-shot, so there was previously no second attempt), `.rename` and `.share-chat`. A single `video-conference.updated` stream event tells an open call window that the conference it is showing has changed.

### Patch Changes

- ([#41910](https://github.com/RocketChat/Rocket.Chat/pull/41910)) Fixes federated typing indicators being dropped, or attributed to the wrong person, when `UI_Use_Real_Name` is enabled

- <details><summary>Updated dependencies [3e51ba30e3d48a418adb3bfa1bd41fa69cf636e9, 75e5b937aab6f6884df522af9e4aee2b6463fdfd, e7fd972c86b04b8cf80e7be8ec825f176939203b, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 38ea6ba80fd0e8d7c41a44278d54703b5d70da56, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 7d7a5c403e175df889afe303c34b9154c4ad6d70, 2f18297792c973da326be7253f497d239ea6f2b0, 4be043d9356fd50d2e3e1b585008368f90e95505, 781a3bccc16378284afabae87abf11897c6e1013, b263243745917337314259cf987c0e989cf0cdc9, 4be043d9356fd50d2e3e1b585008368f90e95505, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 6b7ce0cc0f32cda7a78b91effaff5fc02aab4340, 37faaa89ad1b4b721d6054e40a91327bd8140525, 4964afe2dd4301ae02ba0299231fc946920837b9]:</summary>
  - @rocket.chat/media-signaling@1.3.0-rc.0
  - @rocket.chat/models@2.6.0-rc.0
  - @rocket.chat/core-typings@8.9.0-rc.0
  - @rocket.chat/rest-typings@8.9.0-rc.0
  - @rocket.chat/ui-kit@1.2.0-rc.0
  - @rocket.chat/http-router@7.9.24-rc.0

  </details>

## 0.16.0

### Minor Changes

- ([#41747](https://github.com/RocketChat/Rocket.Chat/pull/41747)) Adds status visibility, letting users hide their presence and status message from specific people they choose. Blocked people see that user as offline, indistinguishable from genuinely offline, and the block can be lifted at any time — changes apply live, without a reload.

### Patch Changes

- <details><summary>Updated dependencies [097884fb750bb68396a299230e2f20219dfe0e5a, 4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, 7b7f88ffa061d72db8297e9e62d72c3ab94603ab, 18f5eb45d098ca64d403fdae4704211000efba29, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 6dc66fbe33b7dae6e386e51dadb56b0a70994e80, 20528861308cee6561444fd970c9a080013a7ecf, 5deefe2766132f13118f38dc42cf1c9895208961, 8984df841e1ecc46198e073982adabc1f069c352, 7f9592dc92567993f41d0e3510ecc9c00637a4cc, a9f3e6cd3f31eac17bec626287fcf815d802e9b9, 742009a09148e33d141f50691cdec0f7e9818535]:</summary>
  - @rocket.chat/rest-typings@8.8.0
  - @rocket.chat/core-typings@8.8.0
  - @rocket.chat/models@2.5.0
  - @rocket.chat/media-signaling@1.2.0

  </details>

## 0.16.0-rc.0

### Minor Changes

- ([#41747](https://github.com/RocketChat/Rocket.Chat/pull/41747)) Adds status visibility, letting users hide their presence and status message from specific people they choose. Blocked people see that user as offline, indistinguishable from genuinely offline, and the block can be lifted at any time — changes apply live, without a reload.

### Patch Changes

- <details><summary>Updated dependencies [097884fb750bb68396a299230e2f20219dfe0e5a, 4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, 7b7f88ffa061d72db8297e9e62d72c3ab94603ab, 18f5eb45d098ca64d403fdae4704211000efba29, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 6dc66fbe33b7dae6e386e51dadb56b0a70994e80, 20528861308cee6561444fd970c9a080013a7ecf, 5deefe2766132f13118f38dc42cf1c9895208961, 8984df841e1ecc46198e073982adabc1f069c352, 7f9592dc92567993f41d0e3510ecc9c00637a4cc, a9f3e6cd3f31eac17bec626287fcf815d802e9b9, 742009a09148e33d141f50691cdec0f7e9818535]:</summary>
  - @rocket.chat/rest-typings@8.8.0-rc.0
  - @rocket.chat/core-typings@8.8.0-rc.0
  - @rocket.chat/models@2.5.0-rc.0
  - @rocket.chat/media-signaling@1.2.0-rc.0
  - @rocket.chat/http-router@7.9.23
  - @rocket.chat/message-parser@0.32.0
  - @rocket.chat/ui-kit@1.1.0

  </details>

## 0.15.0

### Minor Changes

- ([#40890](https://github.com/RocketChat/Rocket.Chat/pull/40890)) Adds AI Search with semantic message results, optional OpenAI-compatible answers, and AI Center configuration.

### Patch Changes

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, eec6083bb88f0caa1bd0de28b93b926a11c17507, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, adc15707128bc3fbe1ccd1cd57e9d30a702fa6ca, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 4b57346a59b5c9433c25845c886be11af1bf71d4, 8d8cd01d0a4e6872ed543320c966efd52140e884, ffe1b646226eeeda5a4d4697c831e568ec1eec64, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, 719e3db9734708e812ceb33483ffaa2e064b4d59, b2b5edf5b37be3ee070290553f6aec42c39c98f6, 4117a1d3fb07905e8c9488a96f368747b48d528e, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17, 1cc7bbdef9330899a8207d3d55130f48321d68f1, e5da5d016948c9bb5cfd784a65396e08e61264c4, 70c0ff0967cc50144dba4971fc7c3f3e996264a3]:</summary>
  - @rocket.chat/core-typings@8.7.0
  - @rocket.chat/models@2.4.0
  - @rocket.chat/rest-typings@8.7.0
  - @rocket.chat/message-parser@0.32.0

  </details>

## 0.15.0-rc.0

### Minor Changes

- ([#40890](https://github.com/RocketChat/Rocket.Chat/pull/40890)) Adds AI Search with semantic message results, optional OpenAI-compatible answers, and AI Center configuration.

### Patch Changes

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, eec6083bb88f0caa1bd0de28b93b926a11c17507, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, adc15707128bc3fbe1ccd1cd57e9d30a702fa6ca, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 4b57346a59b5c9433c25845c886be11af1bf71d4, 8d8cd01d0a4e6872ed543320c966efd52140e884, ffe1b646226eeeda5a4d4697c831e568ec1eec64, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, 719e3db9734708e812ceb33483ffaa2e064b4d59, b2b5edf5b37be3ee070290553f6aec42c39c98f6, 4117a1d3fb07905e8c9488a96f368747b48d528e, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17, 1cc7bbdef9330899a8207d3d55130f48321d68f1, e5da5d016948c9bb5cfd784a65396e08e61264c4, 70c0ff0967cc50144dba4971fc7c3f3e996264a3]:</summary>
  - @rocket.chat/core-typings@8.7.0-rc.0
  - @rocket.chat/models@2.4.0-rc.0
  - @rocket.chat/rest-typings@8.7.0-rc.0
  - @rocket.chat/message-parser@0.32.0-rc.0

  </details>

## 0.14.2

### Patch Changes

- ([#41009](https://github.com/RocketChat/Rocket.Chat/pull/41009)) Fixes an issue where updating an app in quick succession could crash the server.

- ([#40274](https://github.com/RocketChat/Rocket.Chat/pull/40274)) Adds the backend foundation for a unified presence engine with a priority-based claim system (internal > manual > external), status expiration, and previous state restore.

- <details><summary>Updated dependencies [73e12e1707baea845395e0582892f65456598672, ebc9c17b6ba63ee754320eadfba20c024c53c18f, 7380c44c751eff9ee624d80bf26370411ffed78b, f4f361234f00bd44efe348df4355e9d3cf80efe0, 9a36221f1fbf5ca417325204637c9f32fe760443, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, 9a36221f1fbf5ca417325204637c9f32fe760443, 9a36221f1fbf5ca417325204637c9f32fe760443, fa685d0ddfdf1167705a58b5d846a993144e3734, 6bd9182ae1d914a55e70866db43e8d2038f7be28, 6fa5378a940cbc809800b3c7d7c0639810bb0ab8, f63b965f82b0ddc590c633706f7c31c8c5251b53, 5d5edd8520ddb424bd336e3ec802c1f4a4e7d1ce]:</summary>
  - @rocket.chat/models@2.3.1
  - @rocket.chat/media-signaling@1.1.0
  - @rocket.chat/core-typings@8.6.0
  - @rocket.chat/rest-typings@8.6.0

  </details>

## 0.14.2-rc.0

### Patch Changes

- ([#41009](https://github.com/RocketChat/Rocket.Chat/pull/41009)) Fixes an issue where updating an app in quick succession could crash the server.

- ([#40274](https://github.com/RocketChat/Rocket.Chat/pull/40274)) Adds the backend foundation for a unified presence engine with a priority-based claim system (internal > manual > external), status expiration, and previous state restore.

- <details><summary>Updated dependencies [73e12e1707baea845395e0582892f65456598672, ebc9c17b6ba63ee754320eadfba20c024c53c18f, 7380c44c751eff9ee624d80bf26370411ffed78b, f4f361234f00bd44efe348df4355e9d3cf80efe0, 9a36221f1fbf5ca417325204637c9f32fe760443, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, 9a36221f1fbf5ca417325204637c9f32fe760443, 9a36221f1fbf5ca417325204637c9f32fe760443, fa685d0ddfdf1167705a58b5d846a993144e3734, 6bd9182ae1d914a55e70866db43e8d2038f7be28, f63b965f82b0ddc590c633706f7c31c8c5251b53]:</summary>
  - @rocket.chat/models@2.3.1-rc.0
  - @rocket.chat/media-signaling@1.1.0-rc.0
  - @rocket.chat/core-typings@8.6.0-rc.0
  - @rocket.chat/rest-typings@8.6.0-rc.0

  </details>

## 0.14.1

### Patch Changes

- <details><summary>Updated dependencies [90f15e32ae843ed146ccf711ee3201408d1e8731, f7d47dd3517ec14ca2ec5c3c95fcdf9e1e2fb8b0, 4c3984593017d59edd631bf8ae4f35f9d3c3db36, b6b04aadfcc8558f888b334e37c46a77e5816237, 4704bf81ca370f120af32185a7c55407a26f8514, 12897e25d0dc25b7373f5264d38f38a5a7444257, e45585b70a3a7b75434c88e4b2ea9af0a0764a76, b1c2668b74bfb49ebaefe2f581b2f8be5d4d1dd6, 90f15e32ae843ed146ccf711ee3201408d1e8731]:</summary>
  - @rocket.chat/ui-kit@1.1.0
  - @rocket.chat/models@2.3.0
  - @rocket.chat/rest-typings@8.5.0
  - @rocket.chat/core-typings@8.5.0

  </details>

## 0.14.1-rc.0

### Patch Changes

- <details><summary>Updated dependencies [90f15e32ae843ed146ccf711ee3201408d1e8731, f7d47dd3517ec14ca2ec5c3c95fcdf9e1e2fb8b0, 4c3984593017d59edd631bf8ae4f35f9d3c3db36, ae9f740d6af20557eac61b4af902c868b4132b49, b6b04aadfcc8558f888b334e37c46a77e5816237, 4704bf81ca370f120af32185a7c55407a26f8514, 12897e25d0dc25b7373f5264d38f38a5a7444257, e45585b70a3a7b75434c88e4b2ea9af0a0764a76, b1c2668b74bfb49ebaefe2f581b2f8be5d4d1dd6, 90f15e32ae843ed146ccf711ee3201408d1e8731]:</summary>
  - @rocket.chat/ui-kit@1.1.0-rc.0
  - @rocket.chat/models@2.3.0-rc.0
  - @rocket.chat/rest-typings@8.5.0-rc.0
  - @rocket.chat/core-typings@8.5.0-rc.0

  </details>

## 0.14.0

### Minor Changes

- ([#40141](https://github.com/RocketChat/Rocket.Chat/pull/40141)) Adds a new REST endpoint to accept or reject media calls without an active media session

- ([#40093](https://github.com/RocketChat/Rocket.Chat/pull/40093)) Adds new API endpoints to load the user's current voice call state from the server

- ([#39845](https://github.com/RocketChat/Rocket.Chat/pull/39845)) Adds support for setting up Virtru as a PDP (Policy Decision Point) for ABAC.

### Patch Changes

- <details><summary>Updated dependencies [53e32c7df1bf40598d65d170fd50c55f752f2951, 53e32c7df1bf40598d65d170fd50c55f752f2951, 2632182e429d337325fe3b1e28ea52ab12d99591, 21cd54f87de5837fe6c999a44bd15be34b9fe905, 278b84f78360e53792a2e5d7620615039a0e15e9, 12c44d2db65af9f90c741da621164f5738fc19f5, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 9713af36f5c0d673f2d2093015f322341706bab0, 53e32c7df1bf40598d65d170fd50c55f752f2951, 53e32c7df1bf40598d65d170fd50c55f752f2951, f3fa3ee2f2e53b777de9abd466f1b76a1ec1b96c, c544b805d1c03f8eae9d061cd48838206207a7c9, 4e99ff6c1a99ac569cf444f9de9b5fe5ac3262b2, 8c0e16ca29b393cfa50b425520db48ba5a74f678, f4dfb8ddc2049692371aeb084110b5768151b5df]:</summary>
  - @rocket.chat/message-parser@0.31.36
  - @rocket.chat/media-signaling@1.0.0
  - @rocket.chat/models@2.2.0
  - @rocket.chat/core-typings@8.4.0
  - @rocket.chat/rest-typings@8.4.0
  - @rocket.chat/http-router@7.9.23

  </details>

## 0.14.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.4.0-rc.2
  - @rocket.chat/rest-typings@8.4.0-rc.2
  - @rocket.chat/http-router@7.9.23-rc.2
  - @rocket.chat/models@2.2.0-rc.2

  </details>

## 0.14.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies [2632182e429d337325fe3b1e28ea52ab12d99591]:</summary>
  - @rocket.chat/media-signaling@1.0.0-rc.1
  - @rocket.chat/core-typings@8.4.0-rc.1
  - @rocket.chat/rest-typings@8.4.0-rc.1
  - @rocket.chat/http-router@7.9.23-rc.1
  - @rocket.chat/models@2.2.0-rc.1

  </details>

## 0.13.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.2
  - @rocket.chat/rest-typings@8.3.2
  - @rocket.chat/http-router@7.9.22
  - @rocket.chat/models@2.1.4

  </details>

## 0.13.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.1
  - @rocket.chat/rest-typings@8.3.1
  - @rocket.chat/http-router@7.9.21
  - @rocket.chat/models@2.1.3

  </details>

## 0.14.0-rc.0

### Minor Changes

- ([#40141](https://github.com/RocketChat/Rocket.Chat/pull/40141)) Adds a new REST endpoint to accept or reject media calls without an active media session

- ([#40093](https://github.com/RocketChat/Rocket.Chat/pull/40093)) Adds new API endpoints to load the user's current voice call state from the server

- ([#39845](https://github.com/RocketChat/Rocket.Chat/pull/39845)) Adds support for setting up Virtru as a PDP (Policy Decision Point) for ABAC.

### Patch Changes

- <details><summary>Updated dependencies [53e32c7df1bf40598d65d170fd50c55f752f2951, 53e32c7df1bf40598d65d170fd50c55f752f2951, 21cd54f87de5837fe6c999a44bd15be34b9fe905, 278b84f78360e53792a2e5d7620615039a0e15e9, 12c44d2db65af9f90c741da621164f5738fc19f5, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 9713af36f5c0d673f2d2093015f322341706bab0, 53e32c7df1bf40598d65d170fd50c55f752f2951, 53e32c7df1bf40598d65d170fd50c55f752f2951, f3fa3ee2f2e53b777de9abd466f1b76a1ec1b96c, c544b805d1c03f8eae9d061cd48838206207a7c9, 4e99ff6c1a99ac569cf444f9de9b5fe5ac3262b2, 8c0e16ca29b393cfa50b425520db48ba5a74f678, f4dfb8ddc2049692371aeb084110b5768151b5df]:</summary>
  - @rocket.chat/message-parser@0.31.36-rc.0
  - @rocket.chat/models@2.2.0-rc.0
  - @rocket.chat/media-signaling@0.3.0-rc.0
  - @rocket.chat/core-typings@8.4.0-rc.0
  - @rocket.chat/rest-typings@8.4.0-rc.0
  - @rocket.chat/http-router@7.9.21-rc.0

  </details>

## 0.13.2

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [602b20a8c570b895eb296ecfe39c9b7fcb12fabd, e2068892bf1ffc88b15ab71ad743cf84e5d31ed5, d1bf2cc675e80403659d388a1fbbdc6f73889dad, 02b1e6e6a184850d21e335077ca30382a1c7a66b, 9a70095296dbf516b0113a9a65e09f25137b2eaf, cd2fc208d351032c0b729755af4886665dca08b6, 87f9262af4a543d52642a54e1ef546d509a79e23, a4e3c1635d55ec4ce04cbde741426770e43581fb, 539659af22bc19880eda047dfc0b152472ccb65c, b1b1d6ccd81c90d231a7e594f834965c6e5f4fae, 1741a20dd86c353755becfc706cd9ad63df09cfa, 5518503736b72674753e711ba4089d177ab988a5, a4341ec67d1f0413f30bbabfd292d1b0a41728b2, 40253146de8d8f83737e71b0ade7c67e0c295a28, 803b8075514de54c9ff34ba0c9aa3ee5fc3bbe61, 1361a1f4f1e3c0cc3f2a191cef8eccc12a714cde, 2a2701098536b32143003be8d267891978c708c9, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, 37acece030bc9f39bdaa86ab0130eb818332033e, d8baf395181b70fef9ce448eb509f65b66049615, ddc0ed34b03072362d166f1160104a9332b362e8, d83a1a9753464ee916845b3c88757bbcf76884a5, eae3fb3136bd0b48294c050a71b0a36d05ca02b0, 4c2e444216efd514ab406fe8e9cd127ef971d566, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, 78b3fe3ef20e3a545b84551ba3f85cb40e862ba7, 98a6c58a38c053c60db2b4d53a9df0e94fecf0ba, 29b453e1def8092a8d78c28736e2bfb24229717b, 39f2e87e1caa6842e69155f033205cfdc4767b9e, c117492ad90d291a361eedc929506f557495caf7, 7c7324184589a15bf3e67b4f0c1cc222f8d48db3]:</summary>
  - @rocket.chat/models@2.1.2
  - @rocket.chat/message-parser@0.31.35
  - @rocket.chat/ui-kit@1.0.0
  - @rocket.chat/rest-typings@8.3.0
  - @rocket.chat/media-signaling@0.2.0
  - @rocket.chat/core-typings@8.3.0
  - @rocket.chat/http-router@7.9.20
  - @rocket.chat/tracing@0.0.2

  </details>

## 0.13.2-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.4
  - @rocket.chat/rest-typings@8.3.0-rc.4
  - @rocket.chat/http-router@7.9.20-rc.4
  - @rocket.chat/models@2.1.2-rc.4

  </details>

## 0.13.2-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.3
  - @rocket.chat/rest-typings@8.3.0-rc.3
  - @rocket.chat/http-router@7.9.20-rc.3
  - @rocket.chat/models@2.1.2-rc.3

  </details>

## 0.13.2-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.2
  - @rocket.chat/rest-typings@8.3.0-rc.2
  - @rocket.chat/http-router@7.9.20-rc.2
  - @rocket.chat/models@2.1.2-rc.2

  </details>

## 0.13.2-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.1
  - @rocket.chat/rest-typings@8.3.0-rc.1
  - @rocket.chat/http-router@7.9.20-rc.1
  - @rocket.chat/models@2.1.2-rc.1

  </details>

## 0.13.2-rc.0

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [602b20a8c570b895eb296ecfe39c9b7fcb12fabd, e2068892bf1ffc88b15ab71ad743cf84e5d31ed5, d1bf2cc675e80403659d388a1fbbdc6f73889dad, 02b1e6e6a184850d21e335077ca30382a1c7a66b, 9a70095296dbf516b0113a9a65e09f25137b2eaf, cd2fc208d351032c0b729755af4886665dca08b6, 87f9262af4a543d52642a54e1ef546d509a79e23, a4e3c1635d55ec4ce04cbde741426770e43581fb, 539659af22bc19880eda047dfc0b152472ccb65c, b1b1d6ccd81c90d231a7e594f834965c6e5f4fae, 1741a20dd86c353755becfc706cd9ad63df09cfa, 5518503736b72674753e711ba4089d177ab988a5, a4341ec67d1f0413f30bbabfd292d1b0a41728b2, 40253146de8d8f83737e71b0ade7c67e0c295a28, 803b8075514de54c9ff34ba0c9aa3ee5fc3bbe61, 1361a1f4f1e3c0cc3f2a191cef8eccc12a714cde, 2a2701098536b32143003be8d267891978c708c9, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, 37acece030bc9f39bdaa86ab0130eb818332033e, d8baf395181b70fef9ce448eb509f65b66049615, ddc0ed34b03072362d166f1160104a9332b362e8, d83a1a9753464ee916845b3c88757bbcf76884a5, eae3fb3136bd0b48294c050a71b0a36d05ca02b0, 4c2e444216efd514ab406fe8e9cd127ef971d566, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, 78b3fe3ef20e3a545b84551ba3f85cb40e862ba7, 98a6c58a38c053c60db2b4d53a9df0e94fecf0ba, 29b453e1def8092a8d78c28736e2bfb24229717b, 39f2e87e1caa6842e69155f033205cfdc4767b9e, c117492ad90d291a361eedc929506f557495caf7, 7c7324184589a15bf3e67b4f0c1cc222f8d48db3]:</summary>
  - @rocket.chat/models@2.1.2-rc.0
  - @rocket.chat/message-parser@0.31.35-rc.0
  - @rocket.chat/ui-kit@1.0.0-rc.0
  - @rocket.chat/rest-typings@8.3.0-rc.0
  - @rocket.chat/media-signaling@0.2.0-rc.0
  - @rocket.chat/core-typings@8.3.0-rc.0
  - @rocket.chat/http-router@7.9.20-rc.0
  - @rocket.chat/tracing@0.0.2-rc.0

  </details>

## 0.13.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.1
  - @rocket.chat/rest-typings@8.2.1
  - @rocket.chat/http-router@7.9.19
  - @rocket.chat/models@2.1.1

  </details>

## 0.13.0

### Minor Changes

- ([#38173](https://github.com/RocketChat/Rocket.Chat/pull/38173)) Adds a new endpoint to delete uploaded files individually

### Patch Changes

- ([#38616](https://github.com/RocketChat/Rocket.Chat/pull/38616)) Fixes device management logout not redirecting to login page.

- ([#38415](https://github.com/RocketChat/Rocket.Chat/pull/38415)) Fixes delete message permission check in read-only rooms to validate the deleting user's unmuted status instead of the message sender's

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, 098f0a7467332f10a7bea5d435ae2ca3b5431fc9, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34, 88da141f3c2af6f91980c7ca8b8777161f99a068, 1c474580b768358b49c93002b1277e7065df02fe, 75d089ca40248af963d7cd2a8034c3c6de6b971e, 3b003e6b69c11b280d55bcc8db2f3e4ae7a4a573, 508b4a17d76dc1cd7d3a55bdba826216f51432e2, 562d5ce6ad8afc67bef61e91939f8c21c4501610, 123aebec2caa74b17d2b5dcbd2a2db2e687cf3ac]:</summary>
  - @rocket.chat/core-typings@8.2.0
  - @rocket.chat/models@2.1.0
  - @rocket.chat/message-parser@0.31.34
  - @rocket.chat/rest-typings@8.2.0
  - @rocket.chat/http-router@7.9.18

  </details>

## 0.13.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.2
  - @rocket.chat/rest-typings@8.2.0-rc.2
  - @rocket.chat/http-router@7.9.18-rc.2
  - @rocket.chat/models@2.1.0-rc.2

  </details>

## 0.13.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.1
  - @rocket.chat/rest-typings@8.2.0-rc.1
  - @rocket.chat/http-router@7.9.18-rc.1
  - @rocket.chat/models@2.1.0-rc.1

  </details>

## 0.13.0-rc.0

### Minor Changes

- ([#38173](https://github.com/RocketChat/Rocket.Chat/pull/38173)) Adds a new endpoint to delete uploaded files individually

### Patch Changes

- ([#38616](https://github.com/RocketChat/Rocket.Chat/pull/38616)) Fixes device management logout not redirecting to login page.

- ([#38415](https://github.com/RocketChat/Rocket.Chat/pull/38415)) Fixes delete message permission check in read-only rooms to validate the deleting user's unmuted status instead of the message sender's

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, 098f0a7467332f10a7bea5d435ae2ca3b5431fc9, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34, 88da141f3c2af6f91980c7ca8b8777161f99a068, 1c474580b768358b49c93002b1277e7065df02fe, 75d089ca40248af963d7cd2a8034c3c6de6b971e, 3b003e6b69c11b280d55bcc8db2f3e4ae7a4a573, 508b4a17d76dc1cd7d3a55bdba826216f51432e2, 562d5ce6ad8afc67bef61e91939f8c21c4501610, 123aebec2caa74b17d2b5dcbd2a2db2e687cf3ac]:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.0
  - @rocket.chat/models@2.1.0-rc.0
  - @rocket.chat/message-parser@0.31.34-rc.0
  - @rocket.chat/rest-typings@8.2.0-rc.0
  - @rocket.chat/http-router@7.9.18-rc.0

  </details>

## 0.12.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.1
  - @rocket.chat/rest-typings@8.1.1
  - @rocket.chat/http-router@7.9.17
  - @rocket.chat/models@2.0.3

  </details>

## 0.12.2

### Patch Changes

- ([#38151](https://github.com/RocketChat/Rocket.Chat/pull/38151)) Changes OEmbed URL processing. Now, the processing is done asynchronously and has a configurable timeout for each request. Additionally, the `API_EmbedIgnoredHosts` setting now accepts wildcard domains.

- <details><summary>Updated dependencies [f4fa393fccb6abefbe6fb6550563e8ca21fc792d, fd319d58a621d66c20029fd962ddb24a1a24ecc3, 5c3c52b1fc8b0bd52d4744614ad4d2b8e2e03937, bed615ef323d4018f779cda013255ac9147e4cde, 6654c5b481f91bdcb03d68ee0f3a12d58201137e, 020dfbcab6a940ca2e03d802d0f6b54714a34aa2, 5fa150953b86ff36face25083ed49e8c97a8044d, 05c415b94cb91907de39a39c6d277579258f334e, ccd76942bf74322f21deb855af5348856463b82a]:</summary>
  - @rocket.chat/models@2.0.2
  - @rocket.chat/rest-typings@8.1.0
  - @rocket.chat/message-parser@0.31.33
  - @rocket.chat/core-typings@8.1.0
  - @rocket.chat/http-router@7.9.16

  </details>

## 0.12.2-rc.2

### Patch Changes

- <details><summary>Updated dependencies [bed615ef323d4018f779cda013255ac9147e4cde]:</summary>
  - @rocket.chat/message-parser@0.31.33-rc.0
  - @rocket.chat/core-typings@8.1.0-rc.2
  - @rocket.chat/rest-typings@8.1.0-rc.2
  - @rocket.chat/http-router@7.9.16-rc.2
  - @rocket.chat/models@2.0.2-rc.2

  </details>

## 0.12.2-rc.1

### Patch Changes

- <details><summary>Updated dependencies [fd319d58a621d66c20029fd962ddb24a1a24ecc3]:</summary>
  - @rocket.chat/rest-typings@8.1.0-rc.1
  - @rocket.chat/http-router@7.9.15-rc.1
  - @rocket.chat/models@2.0.1-rc.1
  - @rocket.chat/core-typings@8.1.0-rc.1

  </details>

## 0.12.2-rc.0

### Patch Changes

- ([#38151](https://github.com/RocketChat/Rocket.Chat/pull/38151)) Changes OEmbed URL processing. Now, the processing is done asynchronously and has a configurable timeout for each request. Additionally, the `API_EmbedIgnoredHosts` setting now accepts wildcard domains.

- <details><summary>Updated dependencies [f4fa393fccb6abefbe6fb6550563e8ca21fc792d, 5c3c52b1fc8b0bd52d4744614ad4d2b8e2e03937, 6654c5b481f91bdcb03d68ee0f3a12d58201137e, 020dfbcab6a940ca2e03d802d0f6b54714a34aa2, 5fa150953b86ff36face25083ed49e8c97a8044d, 05c415b94cb91907de39a39c6d277579258f334e, ccd76942bf74322f21deb855af5348856463b82a]:</summary>
  - @rocket.chat/models@2.0.1-rc.0
  - @rocket.chat/rest-typings@8.1.0-rc.0
  - @rocket.chat/core-typings@8.1.0-rc.0
  - @rocket.chat/http-router@7.9.15-rc.0

  </details>

## 0.12.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.1
  - @rocket.chat/rest-typings@8.0.1
  - @rocket.chat/http-router@7.9.15
  - @rocket.chat/models@2.0.1

  </details>

## 0.12.0

### Minor Changes

- ([#37672](https://github.com/RocketChat/Rocket.Chat/pull/37672)) Removes deprecated VoIP from Omnichannel

- ([#37672](https://github.com/RocketChat/Rocket.Chat/pull/37672)) Removes Deprecated FreeSwitch integration

- ([#37091](https://github.com/RocketChat/Rocket.Chat/pull/37091)) Adds Attribute Based Access Control (ABAC) for private channels & private teams.

### Patch Changes

- ([#37791](https://github.com/RocketChat/Rocket.Chat/pull/37791)) Fixes an issue where cases of invites that were canceled or disinvited were not being handled.

- ([#37551](https://github.com/RocketChat/Rocket.Chat/pull/37551)) Ensures presence stays accurate by refreshing connections on heartbeats and removing stale sessions.

- <details><summary>Updated dependencies [347b8f973440f3e2239f79c00c2d9b430859eef2, b802430fbfdc7fa69a976468dc6dee6f3c4de26f, 872da49986436d2efa65fc42e416b45d706fd59c, 176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, f3f0b273ab49e9d1048ba43d52eb36005274905e, ac11ea05ffadeca978c794ff38d5199d9acb2c29, a1d65f493fdb039d34ef4f65d243a97931763f4b, ddc935727e9a7275813006d9dcaa7fe866610844, 733c94b996204151f580de2dd7f3402124b70977, d3538e7045c41f91b8c561d44e5485ff93b93745, a5a7343a835b04812c70699be1b13e54f0e10d48, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, 476a070b0099b95e4c463ee85960c4dcfbd87120, 239f4b1171bcf448cfba345cc90c4b5cd7c21afc, dc67590d14d510b069dee074c55314c56f74bb11, be80b724a636877294b5e5baa501d070941131dd, dccdcc5b4a0da4814f72a020bc4eccb8ea2497d8, 5ac1863be4c6e82666989f4b569928c0805691ff, ec0f8b435dd12c218adffa8892737c7ced4debb8, cb3c5e3455606a045f95f168dae6ed32a387697c, ae1e2faaeb6f7a086f8affde4c8a81e55e2a0e04, 5b3f93c47a03b628d613a77005e92021cd6cee4b]:</summary>
  - @rocket.chat/rest-typings@8.0.0
  - @rocket.chat/core-typings@8.0.0
  - @rocket.chat/models@2.0.0
  - @rocket.chat/media-signaling@0.1.1
  - @rocket.chat/ui-kit@0.39.0
  - @rocket.chat/http-router@7.9.14

  </details>

## 0.12.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.5
  - @rocket.chat/rest-typings@8.0.0-rc.5
  - @rocket.chat/http-router@7.9.14-rc.5
  - @rocket.chat/models@2.0.0-rc.5

  </details>

## 0.12.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.4
  - @rocket.chat/rest-typings@8.0.0-rc.4
  - @rocket.chat/http-router@7.9.14-rc.4
  - @rocket.chat/models@2.0.0-rc.4

  </details>

## 0.12.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies [ae1e2faaeb6f7a086f8affde4c8a81e55e2a0e04]:</summary>
  - @rocket.chat/media-signaling@0.1.1-rc.1
  - @rocket.chat/core-typings@8.0.0-rc.3
  - @rocket.chat/rest-typings@8.0.0-rc.3
  - @rocket.chat/http-router@7.9.14-rc.3
  - @rocket.chat/models@2.0.0-rc.3

  </details>

## 0.12.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.2
  - @rocket.chat/rest-typings@8.0.0-rc.2
  - @rocket.chat/http-router@7.9.14-rc.2
  - @rocket.chat/models@2.0.0-rc.2

  </details>

## 0.12.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.1
  - @rocket.chat/rest-typings@8.0.0-rc.1
  - @rocket.chat/http-router@7.9.14-rc.1
  - @rocket.chat/models@2.0.0-rc.1

  </details>

## 0.12.0-rc.0

### Minor Changes

- ([#37672](https://github.com/RocketChat/Rocket.Chat/pull/37672)) Removes deprecated VoIP from Omnichannel

- ([#37672](https://github.com/RocketChat/Rocket.Chat/pull/37672)) Removes Deprecated FreeSwitch integration

- ([#37091](https://github.com/RocketChat/Rocket.Chat/pull/37091)) Adds Attribute Based Access Control (ABAC) for private channels & private teams.

### Patch Changes

- ([#37791](https://github.com/RocketChat/Rocket.Chat/pull/37791)) Fixes an issue where cases of invites that were canceled or disinvited were not being handled.

- ([#37551](https://github.com/RocketChat/Rocket.Chat/pull/37551)) Ensures presence stays accurate by refreshing connections on heartbeats and removing stale sessions.

- <details><summary>Updated dependencies [347b8f973440f3e2239f79c00c2d9b430859eef2, b802430fbfdc7fa69a976468dc6dee6f3c4de26f, 872da49986436d2efa65fc42e416b45d706fd59c, 176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, f3f0b273ab49e9d1048ba43d52eb36005274905e, ac11ea05ffadeca978c794ff38d5199d9acb2c29, a1d65f493fdb039d34ef4f65d243a97931763f4b, ddc935727e9a7275813006d9dcaa7fe866610844, 733c94b996204151f580de2dd7f3402124b70977, d3538e7045c41f91b8c561d44e5485ff93b93745, a5a7343a835b04812c70699be1b13e54f0e10d48, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, 476a070b0099b95e4c463ee85960c4dcfbd87120, 239f4b1171bcf448cfba345cc90c4b5cd7c21afc, dc67590d14d510b069dee074c55314c56f74bb11, be80b724a636877294b5e5baa501d070941131dd, dccdcc5b4a0da4814f72a020bc4eccb8ea2497d8, 5ac1863be4c6e82666989f4b569928c0805691ff, ec0f8b435dd12c218adffa8892737c7ced4debb8, cb3c5e3455606a045f95f168dae6ed32a387697c, 5b3f93c47a03b628d613a77005e92021cd6cee4b]:</summary>
  - @rocket.chat/rest-typings@8.0.0-rc.0
  - @rocket.chat/core-typings@8.0.0-rc.0
  - @rocket.chat/models@2.0.0-rc.0
  - @rocket.chat/media-signaling@0.1.1-rc.0
  - @rocket.chat/ui-kit@0.39.0-rc.0
  - @rocket.chat/http-router@7.9.14-rc.0

  </details>

## 0.11.2

### Patch Changes

- ([#37883](https://github.com/RocketChat/Rocket.Chat/pull/37883) by [@dionisio-bot](https://github.com/dionisio-bot)) Ensures presence stays accurate by refreshing connections on heartbeats and removing stale sessions.

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.2
  - @rocket.chat/rest-typings@7.13.2
  - @rocket.chat/http-router@7.9.13
  - @rocket.chat/models@1.8.2

  </details>

## 0.11.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.1
  - @rocket.chat/rest-typings@7.13.1
  - @rocket.chat/http-router@7.9.12
  - @rocket.chat/models@1.8.1

  </details>

## 0.11.0

### Minor Changes

- ([#36807](https://github.com/RocketChat/Rocket.Chat/pull/36807) by [@tiagoevanp](https://github.com/tiagoevanp)) Adds a `deletedRooms` field to the `users.delete` endpoint response, indicating which rooms were deleted as part of the user deletion process.

### Patch Changes

- <details><summary>Updated dependencies [83642cbe499ba399329449fb8cd652a0405c0795, 7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 44ca3b111f13ac1816a82ab0e4720e9886769c34, 65fbcbed9f64004b953dd9d4182b3fccb8147339, fcb2d1f806c7f2f5c728ed2542cd1a73231a77fd, 035e0c7c387d6c99703513c7c00bf37e86538b71]:</summary>
  - @rocket.chat/models@1.8.0
  - @rocket.chat/core-typings@7.13.0
  - @rocket.chat/ui-kit@0.38.0
  - @rocket.chat/media-signaling@0.1.0
  - @rocket.chat/rest-typings@7.13.0
  - @rocket.chat/http-router@7.9.11

  </details>

## 0.11.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.2
  - @rocket.chat/rest-typings@7.13.0-rc.2
  - @rocket.chat/http-router@7.9.11-rc.2
  - @rocket.chat/models@1.8.0-rc.2

  </details>

## 0.11.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.1
  - @rocket.chat/rest-typings@7.13.0-rc.1
  - @rocket.chat/http-router@7.9.9-rc.1
  - @rocket.chat/models@1.8.0-rc.1
  </details>

## 0.11.0-rc.0

### Minor Changes

- ([#36807](https://github.com/RocketChat/Rocket.Chat/pull/36807) by [@tiagoevanp](https://github.com/tiagoevanp)) Adds a `deletedRooms` field to the `users.delete` endpoint response, indicating which rooms were deleted as part of the user deletion process.

### Patch Changes

- <details><summary>Updated dependencies [83642cbe499ba399329449fb8cd652a0405c0795, 7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 44ca3b111f13ac1816a82ab0e4720e9886769c34, 65fbcbed9f64004b953dd9d4182b3fccb8147339, fcb2d1f806c7f2f5c728ed2542cd1a73231a77fd, 035e0c7c387d6c99703513c7c00bf37e86538b71]:</summary>
  - @rocket.chat/models@1.8.0-rc.0
  - @rocket.chat/core-typings@7.13.0-rc.0
  - @rocket.chat/ui-kit@0.38.0-rc.0
  - @rocket.chat/media-signaling@0.1.0-rc.0
  - @rocket.chat/rest-typings@7.13.0-rc.0
  - @rocket.chat/http-router@7.9.9-rc.0

  </details>

## 0.10.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.2
  - @rocket.chat/rest-typings@7.12.2
  - @rocket.chat/http-router@7.9.10
  - @rocket.chat/models@1.7.3

  </details>

## 0.10.5

### Patch Changes

- <details><summary>Updated dependencies [8cbd9bfd0566cbd7d86d8b40ea7d58d6ef382742]:</summary>
  - @rocket.chat/models@1.7.2
  - @rocket.chat/core-typings@7.12.1
  - @rocket.chat/rest-typings@7.12.1
  - @rocket.chat/http-router@7.9.9

  </details>

## 0.10.4

### Patch Changes

- <details><summary>Updated dependencies [48d1442a07e860fefd6991c97e94d6a9de345afe, d166e2a1ffba4e59361d5f79e8c376fca5cbf12f, 4ab2b7fdb9314538d45abdf4474ea9d2409799be, fd4f9b2523dae23518561cdcfa8d931f87d8964d]:</summary>
  - @rocket.chat/rest-typings@7.12.0
  - @rocket.chat/core-typings@7.12.0
  - @rocket.chat/http-router@7.9.8
  - @rocket.chat/models@1.7.1

  </details>

## 0.10.4-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.4
  - @rocket.chat/rest-typings@7.12.0-rc.4
  - @rocket.chat/http-router@7.9.8-rc.4
  - @rocket.chat/models@1.7.1-rc.4

  </details>

## 0.10.4-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.3
  - @rocket.chat/rest-typings@7.12.0-rc.3
  - @rocket.chat/http-router@7.9.8-rc.3
  - @rocket.chat/models@1.7.1-rc.3

  </details>

## 0.10.4-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.2
  - @rocket.chat/rest-typings@7.12.0-rc.2
  - @rocket.chat/http-router@7.9.8-rc.2
  - @rocket.chat/models@1.7.1-rc.2

  </details>

## 0.10.4-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.1
  - @rocket.chat/rest-typings@7.12.0-rc.1
  - @rocket.chat/http-router@7.9.8-rc.1
  - @rocket.chat/models@1.7.1-rc.1

  </details>

## 0.10.4-rc.0

### Patch Changes

- <details><summary>Updated dependencies [48d1442a07e860fefd6991c97e94d6a9de345afe, d166e2a1ffba4e59361d5f79e8c376fca5cbf12f, 4ab2b7fdb9314538d45abdf4474ea9d2409799be, fd4f9b2523dae23518561cdcfa8d931f87d8964d]:</summary>
  - @rocket.chat/rest-typings@7.12.0-rc.0
  - @rocket.chat/core-typings@7.12.0-rc.0
  - @rocket.chat/http-router@7.9.8-rc.0
  - @rocket.chat/models@1.7.1-rc.0

  </details>

## 0.10.3

### Patch Changes

- ([#36852](https://github.com/RocketChat/Rocket.Chat/pull/36852)) Fixes `teams.addMembers` API to assign team member roles properly.

- <details><summary>Updated dependencies [c102712222cc18c050f45f9279f8eafcff3e7e8a, d76a5578ed0e14fae2a041c0e09d565b28630d76, 8d2ad40c46334aaf35816e52a3b28dc2ac23ce2d, ba793542644d2b725924c4cef253e7d84bc2ff71, 3e177dbd0b65d70bce8587287ba73b30170eb0f7, c5ee569cc3120bb616001fd78687dbf623a6a504, 00611aceec7f158064863f2e829c5a6698687512, c15a47ee1d55118342d0f0ece7af77f6f41132b7, 276c270f34293729182e9ebab61e1ff2c35398fc, b0a4602a4461200b9872b2b073ec56fa55ecb466, 80fbb2eb421253e6066207949eaf2b41871e4428, 90a1759df57814306cbc859409fe041b33db7a39, b74ab6f18ff1343f4835975f663211b005ccc5a1]:</summary>
  - @rocket.chat/models@1.7.0
  - @rocket.chat/rest-typings@7.11.0
  - @rocket.chat/core-typings@7.11.0
  - @rocket.chat/http-router@7.9.7

  </details>

## 0.10.3-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.7
  - @rocket.chat/rest-typings@7.11.0-rc.7
  - @rocket.chat/http-router@7.9.7-rc.7
  - @rocket.chat/models@1.7.0-rc.7

  </details>

## 0.10.3-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.6
  - @rocket.chat/rest-typings@7.11.0-rc.6
  - @rocket.chat/http-router@7.9.6-rc.6
  - @rocket.chat/models@1.7.0-rc.6

  </details>

## 0.10.2-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.5
  - @rocket.chat/rest-typings@7.11.0-rc.5
  - @rocket.chat/http-router@7.9.6-rc.5
  - @rocket.chat/models@1.7.0-rc.5

  </details>

## 0.10.2-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.4
  - @rocket.chat/rest-typings@7.11.0-rc.4
  - @rocket.chat/http-router@7.9.6-rc.4
  - @rocket.chat/models@1.7.0-rc.4

  </details>

## 0.10.2-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.3
  - @rocket.chat/rest-typings@7.11.0-rc.3
  - @rocket.chat/http-router@7.9.6-rc.3
  - @rocket.chat/models@1.7.0-rc.3

  </details>

## 0.10.2-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.2
  - @rocket.chat/rest-typings@7.11.0-rc.2
  - @rocket.chat/http-router@7.9.5-rc.2
  - @rocket.chat/models@1.7.0-rc.2
  </details>

## 0.10.2-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.1
  - @rocket.chat/rest-typings@7.11.0-rc.1
  - @rocket.chat/http-router@7.9.5-rc.1
  - @rocket.chat/models@1.7.0-rc.1

  </details>

## 0.10.2-rc.0

### Patch Changes

- ([#36852](https://github.com/RocketChat/Rocket.Chat/pull/36852)) Fixes `teams.addMembers` API to assign team member roles properly.

- <details><summary>Updated dependencies [c102712222cc18c050f45f9279f8eafcff3e7e8a, d76a5578ed0e14fae2a041c0e09d565b28630d76, 8d2ad40c46334aaf35816e52a3b28dc2ac23ce2d, ba793542644d2b725924c4cef253e7d84bc2ff71, 3e177dbd0b65d70bce8587287ba73b30170eb0f7, c5ee569cc3120bb616001fd78687dbf623a6a504, 00611aceec7f158064863f2e829c5a6698687512, c15a47ee1d55118342d0f0ece7af77f6f41132b7, 276c270f34293729182e9ebab61e1ff2c35398fc, b0a4602a4461200b9872b2b073ec56fa55ecb466, 80fbb2eb421253e6066207949eaf2b41871e4428, 90a1759df57814306cbc859409fe041b33db7a39, b74ab6f18ff1343f4835975f663211b005ccc5a1]:</summary>
  - @rocket.chat/models@1.7.0-rc.0
  - @rocket.chat/rest-typings@7.11.0-rc.0
  - @rocket.chat/core-typings@7.11.0-rc.0
  - @rocket.chat/http-router@7.9.5-rc.0
    </details>

  </details>

## 0.10.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.2
  - @rocket.chat/rest-typings@7.10.2
  - @rocket.chat/models@1.6.2

  </details>

## 0.10.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.1
  - @rocket.chat/rest-typings@7.10.1
  - @rocket.chat/models@1.6.1
    </details>

## 0.10.0

### Minor Changes

- ([#36049](https://github.com/RocketChat/Rocket.Chat/pull/36049)) Introduces the side navigation with a new filtering system. The update adds new filters for All, Mentions, Favorites, and Discussions, as well as dedicated filters for Omnichannel conversations and grouping by Teams, Channels, and DMs.
  > This change is being tested under `Enhanced navigation experience` feature preview, in order to check it you need to enabled it

### Patch Changes

- <details><summary>Updated dependencies [f040b27ff67c31188026a0aed9ba1e9c4f717f08, a54f8837338246842585d037a0d0327a79245811, c5f0be15b31d1de03256f74bd277ad4ab753ada2, b25f05acd07762387fa45d67a1241b982c192f5d, c86fbce9b44942662dc25a599fc12b009fd40a74, 2fea1a79b831999f148505b9442cd584e1b06d09, 2f162a0dca79274d4458a5853afe64c506a7554f, fd32867fd4949bc2951a22075498ccb551cc6bbc, 1ca92c346e45486e9b6afc66566ae38fac65b48f, 5d7dec3a68f7281b4b4531fa708d7fc7589a863c, 17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, dc6acda84bf7452d96f375be3cd97748ed016bfc, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/rest-typings@7.10.0
  - @rocket.chat/models@1.6.0
  - @rocket.chat/core-typings@7.10.0

  </details>

## 0.10.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.6
  - @rocket.chat/rest-typings@7.10.0-rc.6
  - @rocket.chat/models@1.6.0-rc.6

  </details>

## 0.10.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.5
  - @rocket.chat/rest-typings@7.10.0-rc.5
  - @rocket.chat/models@1.6.0-rc.5
  </details>

## 0.10.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.4
  - @rocket.chat/rest-typings@7.10.0-rc.4
  - @rocket.chat/models@1.6.0-rc.4
  </details>

## 0.10.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.3
  - @rocket.chat/rest-typings@7.10.0-rc.3
  - @rocket.chat/models@1.6.0-rc.3

  </details>

## 0.10.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.2
  - @rocket.chat/rest-typings@7.10.0-rc.2
  - @rocket.chat/models@1.6.0-rc.2

  </details>

## 0.10.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.10.0-rc.1
  - @rocket.chat/rest-typings@7.10.0-rc.1
  - @rocket.chat/models@1.6.0-rc.1

  </details>

## 0.10.0-rc.0

### Minor Changes

- ([#36049](https://github.com/RocketChat/Rocket.Chat/pull/36049)) Introduces the side navigation with a new filtering system. The update adds new filters for All, Mentions, Favorites, and Discussions, as well as dedicated filters for Omnichannel conversations and grouping by Teams, Channels, and DMs.
  > This change is being tested under `Enhanced navigation experience` feature preview, in order to check it you need to enabled it

### Patch Changes

- <details><summary>Updated dependencies [f040b27ff67c31188026a0aed9ba1e9c4f717f08, a54f8837338246842585d037a0d0327a79245811, c5f0be15b31d1de03256f74bd277ad4ab753ada2, b25f05acd07762387fa45d67a1241b982c192f5d, c86fbce9b44942662dc25a599fc12b009fd40a74, 2fea1a79b831999f148505b9442cd584e1b06d09, 2f162a0dca79274d4458a5853afe64c506a7554f, fd32867fd4949bc2951a22075498ccb551cc6bbc, 1ca92c346e45486e9b6afc66566ae38fac65b48f, 5d7dec3a68f7281b4b4531fa708d7fc7589a863c, 17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, dc6acda84bf7452d96f375be3cd97748ed016bfc, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/rest-typings@7.10.0-rc.0
  - @rocket.chat/models@1.6.0-rc.0
  - @rocket.chat/core-typings@7.10.0-rc.0

  </details>

## 0.9.15

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.3
  - @rocket.chat/rest-typings@7.9.3
  - @rocket.chat/models@1.5.15
  </details>

## 0.9.14

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.2
  - @rocket.chat/rest-typings@7.9.2
  - @rocket.chat/models@1.5.14
  </details>

## 0.9.13

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.1
  - @rocket.chat/rest-typings@7.9.1
  - @rocket.chat/models@1.5.13

  </details>

## 0.9.12

### Patch Changes

- ([#36099](https://github.com/RocketChat/Rocket.Chat/pull/36099)) Fixes missing UI updates after pruning messages with "Files only" enabled.

- <details><summary>Updated dependencies [459f635a5160fcb0f73fb96b267f76145c11b3e4, 0de9318f344b49cb4afbce6bf8b26f943346343d, 2cec8acd5beddf5ad0c67c29fe632487cb82b026, d4226a564d699e44eb6264095da8de3850071d6b, 6f205101215b4d9890ac62f7acc21257f0cd3cf4, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a, 0b4f3d3c2745ded2c3d299aa6aef01e107cb2de0, 68426bdfae63f7be8db55d17bd40b076290fd102, e5eda7eb5c3e45ff0798559922c732f5b537d023]:</summary>
  - @rocket.chat/models@1.5.12
  - @rocket.chat/rest-typings@7.9.0
  - @rocket.chat/core-typings@7.9.0

  </details>

## 0.9.1-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.0-rc.2
  - @rocket.chat/rest-typings@7.9.0-rc.2
  - @rocket.chat/models@1.5.11-rc.2

  </details>

## 0.9.11-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.9.0-rc.1
  - @rocket.chat/rest-typings@7.9.0-rc.1
  - @rocket.chat/models@1.5.11-rc.1

  </details>

## 0.9.11-rc.0

### Patch Changes

- ([#36099](https://github.com/RocketChat/Rocket.Chat/pull/36099)) Fixes missing UI updates after pruning messages with "Files only" enabled.

- <details><summary>Updated dependencies [459f635a5160fcb0f73fb96b267f76145c11b3e4, 0de9318f344b49cb4afbce6bf8b26f943346343d, 2cec8acd5beddf5ad0c67c29fe632487cb82b026, d4226a564d699e44eb6264095da8de3850071d6b, 6f205101215b4d9890ac62f7acc21257f0cd3cf4, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a, 0b4f3d3c2745ded2c3d299aa6aef01e107cb2de0, 68426bdfae63f7be8db55d17bd40b076290fd102, e5eda7eb5c3e45ff0798559922c732f5b537d023]:</summary>
  - @rocket.chat/models@1.5.11-rc.0
  - @rocket.chat/rest-typings@7.9.0-rc.0
  - @rocket.chat/core-typings@7.9.0-rc.0

  </details>

## 0.9.11

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.3
  - @rocket.chat/rest-typings@7.8.3
  - @rocket.chat/models@1.5.11

  </details>

## 0.9.10

### Patch Changes

- <details><summary>Updated dependencies [617caa8e7be9c650b96cc1fcc5b836eaa3e7ae39]:</summary>
  - @rocket.chat/models@1.5.10
  - @rocket.chat/core-typings@7.8.2
  - @rocket.chat/rest-typings@7.8.2

  </details>

## 0.9.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.1
  - @rocket.chat/rest-typings@7.8.1
  - @rocket.chat/models@1.5.9

  </details>

## 0.9.8

### Patch Changes

- <details><summary>Updated dependencies [5cd7b20d5fb6def0a76743576eaa19fc0bf01c4c, 1eb53d289e1280b5ac4ce4a6995e7fe28d50601a, da288f69a4c169eee942af73f490e7570fe41cc5, 2f8213e4c5b64201eb11c97e6e33d2488df9089d, 2de3aa60aa84bb262d3748065654b4ca7a000858, dc26071ba3e0242d1ea7cf819f05c76ab307b229, 3d024a900426c8bbf646e7ebedce0e17c9f7c140, 3779de0e8c5787f266bdeda5052b27c023c65f1c, d58457d25a9a899ebcc7fd0e1fe11d9d370c50d8]:</summary>
  - @rocket.chat/rest-typings@7.8.0
  - @rocket.chat/models@1.5.8
  - @rocket.chat/core-typings@7.8.0

  </details>

## 0.9.8-rc.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.9
  - @rocket.chat/rest-typings@7.8.0-rc.9
  - @rocket.chat/models@1.5.8-rc.9

  </details>

## 0.9.5-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.8
  - @rocket.chat/rest-typings@7.8.0-rc.8
  - @rocket.chat/models@1.5.5-rc.8

  </details>

## 0.9.5-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.7
  - @rocket.chat/rest-typings@7.8.0-rc.7
  - @rocket.chat/models@1.5.5-rc.7

  </details>

## 0.9.5-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.6
  - @rocket.chat/rest-typings@7.8.0-rc.6
  - @rocket.chat/models@1.5.5-rc.6

  </details>

## 0.9.5-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.5
  - @rocket.chat/rest-typings@7.8.0-rc.5
  - @rocket.chat/models@1.5.5-rc.5

  </details>

## 0.9.5-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.4
  - @rocket.chat/rest-typings@7.8.0-rc.4
  - @rocket.chat/models@1.5.5-rc.4

  </details>

## 0.9.5-rc.3

### Patch Changes

- <details><summary>Updated dependencies [d58457d25a9a899ebcc7fd0e1fe11d9d370c50d8]:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.3
  - @rocket.chat/models@1.5.5-rc.3
  - @rocket.chat/core-typings@7.8.0-rc.3

  </details>

## 0.9.5-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.2
  - @rocket.chat/rest-typings@7.8.0-rc.2
  - @rocket.chat/models@1.5.5-rc.2

  </details>

## 0.9.5-rc.1

## 0.9.8-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.8.0-rc.1
  - @rocket.chat/rest-typings@7.8.0-rc.1
  - @rocket.chat/models@1.5.5-rc.1
  </details>

## 0.9.5-rc.0

### Patch Changes

- <details><summary>Updated dependencies [5cd7b20d5fb6def0a76743576eaa19fc0bf01c4c, 1eb53d289e1280b5ac4ce4a6995e7fe28d50601a, da288f69a4c169eee942af73f490e7570fe41cc5, 2f8213e4c5b64201eb11c97e6e33d2488df9089d, 2de3aa60aa84bb262d3748065654b4ca7a000858, dc26071ba3e0242d1ea7cf819f05c76ab307b229, 3d024a900426c8bbf646e7ebedce0e17c9f7c140, 3779de0e8c5787f266bdeda5052b27c023c65f1c]:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.0
  - @rocket.chat/models@1.5.5-rc.0
  - @rocket.chat/core-typings@7.8.0-rc.0

  </details>

## 0.9.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.4
  - @rocket.chat/rest-typings@7.7.4
  - @rocket.chat/models@1.5.7
  </details>

## 0.9.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.3
  - @rocket.chat/rest-typings@7.7.3
  - @rocket.chat/models@1.5.6

  </details>

## 0.9.5

### Patch Changes

- <details><summary>Updated dependencies [8874a5aab72c962f213d128a54393d95f7dabef8]:</summary>
  - @rocket.chat/rest-typings@7.7.2
  - @rocket.chat/models@1.5.5
  - @rocket.chat/core-typings@7.7.2

  </details>

## 0.9.4

### Patch Changes

- <details><summary>Updated dependencies [016611917a86c738c22f7da4235e3ad38cf81e2a, 710f6b2bc211ba1d06d701f99d17bf2405d19b32]:</summary>
  - @rocket.chat/rest-typings@7.7.1
  - @rocket.chat/models@1.5.4
  - @rocket.chat/core-typings@7.7.1

  </details>

## 0.9.3

### Patch Changes

- <details><summary>Updated dependencies [0c3ac1f67922e25f8122f4e34c22f4d7278ad97a, 7f9748374a3b04f7880003227cde7058e5ea9a68, 7f9748374a3b04f7880003227cde7058e5ea9a68, 6d36fc25a47281aad298edc6fc3a6e981d279f61, 6d334f21b97f0cb98d9af03be5167ff60198f6c1]:</summary>
  - @rocket.chat/models@1.5.3
  - @rocket.chat/rest-typings@7.7.0
  - @rocket.chat/core-typings@7.7.0

  </details>

## 0.9.3-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.6
  - @rocket.chat/rest-typings@7.7.0-rc.6
  - @rocket.chat/models@1.5.3-rc.6

  </details>

## 0.9.3-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.5
  - @rocket.chat/rest-typings@7.7.0-rc.5
  - @rocket.chat/models@1.5.3-rc.5

  </details>

## 0.9.3-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.1-rc.4
  - @rocket.chat/rest-typings@7.7.1-rc.4
  - @rocket.chat/models@1.5.3-rc.4

  </details>

## 0.9.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.3
  - @rocket.chat/rest-typings@7.7.0-rc.3
  - @rocket.chat/models@1.5.1-rc.3
  </details>

## 0.9.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.2
  - @rocket.chat/rest-typings@7.7.0-rc.2
  - @rocket.chat/models@1.5.1-rc.2
  </details>

## 0.9.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.7.0-rc.1
  - @rocket.chat/rest-typings@7.7.0-rc.1
  - @rocket.chat/models@1.5.1-rc.1

  </details>

## 0.9.3-rc.0

### Patch Changes

- <details><summary>Updated dependencies [0c3ac1f67922e25f8122f4e34c22f4d7278ad97a, 7f9748374a3b04f7880003227cde7058e5ea9a68, 7f9748374a3b04f7880003227cde7058e5ea9a68, 6d36fc25a47281aad298edc6fc3a6e981d279f61, 6d334f21b97f0cb98d9af03be5167ff60198f6c1]:</summary>
  - @rocket.chat/models@1.5.1-rc.0
  - @rocket.chat/rest-typings@7.7.0-rc.0
  - @rocket.chat/core-typings@7.7.0-rc.0

  </details>

## 0.9.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.2
  - @rocket.chat/rest-typings@7.6.2
  - @rocket.chat/models@1.5.2
  </details>

## 0.9.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.1
  - @rocket.chat/rest-typings@7.6.1
  - @rocket.chat/models@1.5.1
  </details>

## 0.9.0

### Minor Changes

- ([#35721](https://github.com/RocketChat/Rocket.Chat/pull/35721)) Enhances the `/api/apps/installed` and `/api/apps/:id/status` endpoints so they get apps' status across the cluster in High-Availability and Microservices deployments

### Patch Changes

- ([#35757](https://github.com/RocketChat/Rocket.Chat/pull/35757)) Fixes an issue where the bypass to call methods over microservices always returns to `{}`

- <details><summary>Updated dependencies [aec9eaa941fe9dad81f38d8d18d1b58edd700eb1, 2c190740d0ff166a4cefe8e833b0b2682a41fab1, 3f1cddac558a1edc68c94d635698e1245c7172e2, 45a93a7713546ed2e3e0b3988e1f989371ebf53a, 5f11fea4ab1dc149f82b7d8c5fc556a2cf09fa5e, a8896a7ed96021f1c0d0b1eb44945ee3f69a080b, d8eb824d242cbbeafb11b1c4a806860e4541ba79, bbd0b0d9ed181a156430e2a446d3b56092e3f645, 47ae69912cd90743e7bf836fdee4be481a01bbba, 4b28126ac94cf1d3312b30ad9863ca02673f49d4]:</summary>
  - @rocket.chat/core-typings@7.6.0
  - @rocket.chat/models@1.5.0
  - @rocket.chat/rest-typings@7.6.0

  </details>

## 0.9.0-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.8
  - @rocket.chat/rest-typings@7.6.0-rc.8
  - @rocket.chat/models@1.5.0-rc.8

  </details>

## 0.9.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.7
  - @rocket.chat/rest-typings@7.6.0-rc.7
  - @rocket.chat/models@1.5.0-rc.7

  </details>

## 0.9.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.6
  - @rocket.chat/rest-typings@7.6.0-rc.6
  - @rocket.chat/models@1.5.0-rc.6

  </details>

## 0.9.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.5
  - @rocket.chat/rest-typings@7.6.0-rc.5
  - @rocket.chat/models@1.5.0-rc.5

  </details>

## 0.9.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.4
  - @rocket.chat/rest-typings@7.6.0-rc.4
  - @rocket.chat/models@1.5.0-rc.4

  </details>

## 0.9.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.3
  - @rocket.chat/rest-typings@7.6.0-rc.3
  - @rocket.chat/models@1.5.0-rc.3

  </details>

## 0.9.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.2
  - @rocket.chat/rest-typings@7.6.0-rc.2
  - @rocket.chat/models@1.5.0-rc.2

  </details>

## 0.9.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.1
  - @rocket.chat/rest-typings@7.6.0-rc.1
  - @rocket.chat/models@1.5.0-rc.1

  </details>

## 0.9.0-rc.0

### Minor Changes

- ([#35721](https://github.com/RocketChat/Rocket.Chat/pull/35721)) Enhances the `/api/apps/installed` and `/api/apps/:id/status` endpoints so they get apps' status across the cluster in High-Availability and Microservices deployments

### Patch Changes

- ([#35757](https://github.com/RocketChat/Rocket.Chat/pull/35757)) Fixes an issue where the bypass to call methods over microservices always returns to `{}`

- <details><summary>Updated dependencies [aec9eaa941fe9dad81f38d8d18d1b58edd700eb1, 2c190740d0ff166a4cefe8e833b0b2682a41fab1, 3f1cddac558a1edc68c94d635698e1245c7172e2, 45a93a7713546ed2e3e0b3988e1f989371ebf53a, 5f11fea4ab1dc149f82b7d8c5fc556a2cf09fa5e, a8896a7ed96021f1c0d0b1eb44945ee3f69a080b, d8eb824d242cbbeafb11b1c4a806860e4541ba79, bbd0b0d9ed181a156430e2a446d3b56092e3f645, 47ae69912cd90743e7bf836fdee4be481a01bbba, 4b28126ac94cf1d3312b30ad9863ca02673f49d4]:</summary>
  - @rocket.chat/core-typings@7.6.0-rc.0
  - @rocket.chat/models@1.5.0-rc.0
  - @rocket.chat/rest-typings@7.6.0-rc.0

  </details>

## 0.8.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.1
  - @rocket.chat/rest-typings@7.5.1
  - @rocket.chat/models@1.4.1

  </details>

## 0.8.0

### Minor Changes

- ([#35474](https://github.com/RocketChat/Rocket.Chat/pull/35474)) Adds automatic presence sync based on calendar events, updating the user’s status to “busy” when a meeting starts and reverting it afterward.

### Patch Changes

- <details><summary>Updated dependencies [4ce00382e9877c4d9241747fdd4f4223d70b58a7, 3b5406172c5575f09e9f5a2cb3ff99122900afde, 25592391b04a5a9c5e4be57a3878bca7c7db66b2, c904862b1496cab943e97d28b36d3a24deac21c1, 96432420860651a3279069111972af6ec18c3b8a, cc4111cf0b1458dd97369baf8969734f337650dc, 335f19f5d08b7348263b574e4133ecf93145a79c, 4129dbc934f240a9972aa92ab159ee34e518587a, bb4ff0db3dcedcc715eb4b69b3f8d5c79ce0cb5f]:</summary>
  - @rocket.chat/rest-typings@7.5.0
  - @rocket.chat/models@1.4.0
  - @rocket.chat/core-typings@7.5.0
  - @rocket.chat/message-parser@0.31.32

  </details>

## 0.8.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.5
  - @rocket.chat/rest-typings@7.5.0-rc.5
  - @rocket.chat/models@1.4.0-rc.5

  </details>

## 0.8.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.4
  - @rocket.chat/rest-typings@7.5.0-rc.4
  - @rocket.chat/models@1.4.0-rc.4

  </details>

## 0.8.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.3
  - @rocket.chat/rest-typings@7.5.0-rc.3
  - @rocket.chat/models@1.4.0-rc.3

  </details>

## 0.8.0-rc.2

### Minor Changes

- ([#35474](https://github.com/RocketChat/Rocket.Chat/pull/35474)) Adds automatic presence sync based on calendar events, updating the user’s status to “busy” when a meeting starts and reverting it afterward.

### Patch Changes

- <details><summary>Updated dependencies [cc4111cf0b1458dd97369baf8969734f337650dc]:</summary>
  - @rocket.chat/rest-typings@7.5.0-rc.2
  - @rocket.chat/models@1.4.0-rc.2
  - @rocket.chat/core-typings@7.5.0-rc.2

  </details>

## 0.7.11-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.5.0-rc.1
  - @rocket.chat/rest-typings@7.5.0-rc.1
  - @rocket.chat/models@1.4.0-rc.1

  </details>

## 0.7.11-rc.0

### Patch Changes

- <details><summary>Updated dependencies [4ce00382e9877c4d9241747fdd4f4223d70b58a7, 3b5406172c5575f09e9f5a2cb3ff99122900afde, 25592391b04a5a9c5e4be57a3878bca7c7db66b2, c904862b1496cab943e97d28b36d3a24deac21c1, 96432420860651a3279069111972af6ec18c3b8a, 335f19f5d08b7348263b574e4133ecf93145a79c, 4129dbc934f240a9972aa92ab159ee34e518587a, bb4ff0db3dcedcc715eb4b69b3f8d5c79ce0cb5f]:</summary>
  - @rocket.chat/rest-typings@7.5.0-rc.0
  - @rocket.chat/models@1.4.0-rc.0
  - @rocket.chat/core-typings@7.5.0-rc.0
  - @rocket.chat/message-parser@0.31.32-rc.0

  </details>

## 0.7.10

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.1
  - @rocket.chat/rest-typings@7.4.1
  - @rocket.chat/models@1.3.1

  </details>

## 0.7.9

### Patch Changes

- <details><summary>Updated dependencies [eba8e364e4bef7ed71ebb527738515e8f7914ec7, d5175eeb5be81bab061e5ff8c6991c589bfeb0f4, 0df16c4ca50a6ad8613cfdc11a8ef6cb216fb6a4, 89964144e042c8d9282b51efd89e1e684077fdd7, f80ac66b006080313f4aa5a04706ff9c8790622b, dee90e0791de41997e6df6149c4fe07d3a12c003, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, be5031a21bdcda31270d53d319f7d183e77d84d7]:</summary>
  - @rocket.chat/rest-typings@7.4.0
  - @rocket.chat/models@1.3.0
  - @rocket.chat/core-typings@7.4.0

  </details>

## 0.7.9-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.5
  - @rocket.chat/rest-typings@7.4.0-rc.5
  - @rocket.chat/models@1.3.0-rc.5

  </details>

## 0.7.9-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.4
  - @rocket.chat/rest-typings@7.4.0-rc.4
  - @rocket.chat/models@1.3.0-rc.4

  </details>

## 0.7.8-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.3
  - @rocket.chat/rest-typings@7.4.0-rc.3
  - @rocket.chat/models@1.3.0-rc.3
  </details>

## 0.7.8-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.2
  - @rocket.chat/rest-typings@7.4.0-rc.2
  - @rocket.chat/models@1.3.0-rc.2

  </details>

## 0.7.8-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.4.0-rc.1
  - @rocket.chat/rest-typings@7.4.0-rc.1
  - @rocket.chat/models@1.3.0-rc.1

  </details>

## 0.7.8-rc.0

### Patch Changes

- <details><summary>Updated dependencies [eba8e364e4bef7ed71ebb527738515e8f7914ec7, d5175eeb5be81bab061e5ff8c6991c589bfeb0f4, 0df16c4ca50a6ad8613cfdc11a8ef6cb216fb6a4, 89964144e042c8d9282b51efd89e1e684077fdd7, f80ac66b006080313f4aa5a04706ff9c8790622b, dee90e0791de41997e6df6149c4fe07d3a12c003, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, be5031a21bdcda31270d53d319f7d183e77d84d7]:</summary>
  - @rocket.chat/rest-typings@7.4.0-rc.0
  - @rocket.chat/models@1.3.0-rc.0
  - @rocket.chat/core-typings@7.4.0-rc.0

  </details>

## 0.7.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.3
  - @rocket.chat/rest-typings@7.3.3
  - @rocket.chat/models@1.2.3

  </details>

## 0.7.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.2
  - @rocket.chat/rest-typings@7.3.2
  - @rocket.chat/models@1.2.2

  </details>

## 0.7.6

### Patch Changes

- <details><summary>Updated dependencies [b7905dfebe48d27d0d774fb23cc579ea9dfd01f4]:</summary>
  - @rocket.chat/models@1.2.1
  - @rocket.chat/core-typings@7.3.1
  - @rocket.chat/rest-typings@7.3.1

  </details>

## 0.7.5

### Patch Changes

- <details><summary>Updated dependencies [5506c406f4a22145ece065ad2b797225e94423ca, c75d771c410579d3d7eaabb379871456ded1b111, 8942b0032af976738a7c602fa389803dda30c0dc, 1f54b733eaa91e602baaff74f113c7ef16ddaa89, bfa92f4dba1a16973d7da5a9c0f5d0df998bf944, c0fa1c884cccab47f4e68dd81457c424cf176f11, c8e8518011b8b7d318a2bb2f26b897b196421d76]:</summary>
  - @rocket.chat/models@1.2.0
  - @rocket.chat/rest-typings@7.3.0
  - @rocket.chat/core-typings@7.3.0

  </details>

## 0.7.5-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.5
  - @rocket.chat/rest-typings@7.3.0-rc.5
  - @rocket.chat/models@1.2.0-rc.5

  </details>

## 0.7.5-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.4
  - @rocket.chat/rest-typings@7.3.0-rc.4
  - @rocket.chat/models@1.2.0-rc.4

  </details>

## 0.7.5-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.3
  - @rocket.chat/rest-typings@7.3.0-rc.3
  - @rocket.chat/models@1.2.0-rc.3

  </details>

## 0.7.5-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.2
  - @rocket.chat/rest-typings@7.3.0-rc.2
  - @rocket.chat/models@1.2.0-rc.2

  </details>

## 0.7.5-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.3.0-rc.1
  - @rocket.chat/rest-typings@7.3.0-rc.1
  - @rocket.chat/models@1.2.0-rc.1

  </details>

## 0.7.5-rc.0

### Patch Changes

- <details><summary>Updated dependencies [5506c406f4a22145ece065ad2b797225e94423ca, c75d771c410579d3d7eaabb379871456ded1b111, 8942b0032af976738a7c602fa389803dda30c0dc, 1f54b733eaa91e602baaff74f113c7ef16ddaa89, bfa92f4dba1a16973d7da5a9c0f5d0df998bf944, c8e8518011b8b7d318a2bb2f26b897b196421d76]:</summary>
  - @rocket.chat/models@1.2.0-rc.0
  - @rocket.chat/rest-typings@7.3.0-rc.0
  - @rocket.chat/core-typings@7.3.0-rc.0

  </details>

## 0.7.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.1
  - @rocket.chat/rest-typings@7.2.1
  - @rocket.chat/models@1.1.1

  </details>

## 0.7.3

### Patch Changes

- <details><summary>Updated dependencies [b845fc0093cfaf59093d1e99ccaae77ab741354a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, c43220dcd8c1df86a6143d6553964ad2173903b3, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 75a14b2e013aca7361cac56316f2b7e8c07d9dc8]:</summary>
  - @rocket.chat/rest-typings@7.2.0
  - @rocket.chat/core-typings@7.2.0
  - @rocket.chat/models@1.1.0

  </details>

## 0.7.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.3
  - @rocket.chat/rest-typings@7.2.0-rc.3
  - @rocket.chat/models@1.1.0-rc.3

  </details>

## 0.7.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies [c43220dcd8c1df86a6143d6553964ad2173903b3]:</summary>
  - @rocket.chat/models@1.1.0-rc.2
  - @rocket.chat/core-typings@7.2.0-rc.2
  - @rocket.chat/rest-typings@7.2.0-rc.2

  </details>

## 0.7.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.2.0-rc.1
  - @rocket.chat/rest-typings@7.2.0-rc.1
  - @rocket.chat/models@1.1.0-rc.1

  </details>

## 0.7.3-rc.0

### Patch Changes

- <details><summary>Updated dependencies [b845fc0093cfaf59093d1e99ccaae77ab741354a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 75a14b2e013aca7361cac56316f2b7e8c07d9dc8]:</summary>
  - @rocket.chat/rest-typings@7.2.0-rc.0
  - @rocket.chat/core-typings@7.2.0-rc.0
  - @rocket.chat/models@1.1.0-rc.0

  </details>

## 0.7.2

### Patch Changes

- ([#33719](https://github.com/RocketChat/Rocket.Chat/pull/33719)) stops calling an object through proxy calling getQueueWorker

- <details><summary>Updated dependencies [80e36bfc3938775eb26aa5576f1b9b98896e1cc4, e7edeac3bdd22da0a04b8e873d5a008e249fb4be, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0]:</summary>
  - @rocket.chat/core-typings@7.1.0
  - @rocket.chat/rest-typings@7.1.0
  - @rocket.chat/models@1.0.1

  </details>

## 0.7.2-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.3
  - @rocket.chat/rest-typings@7.1.0-rc.3
  - @rocket.chat/models@1.0.1-rc.3

  </details>

## 0.7.2-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.2
  - @rocket.chat/rest-typings@7.1.0-rc.2
  - @rocket.chat/models@1.0.1-rc.2

  </details>

## 0.7.2-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.1
  - @rocket.chat/rest-typings@7.1.0-rc.1
  - @rocket.chat/models@1.0.1-rc.1

  </details>

## 0.7.2-rc.0

### Patch Changes

- ([#33719](https://github.com/RocketChat/Rocket.Chat/pull/33719)) stops calling an object through proxy calling getQueueWorker

- <details><summary>Updated dependencies [80e36bfc3938775eb26aa5576f1b9b98896e1cc4, e7edeac3bdd22da0a04b8e873d5a008e249fb4be, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0]:</summary>
  - @rocket.chat/core-typings@7.1.0-rc.0
  - @rocket.chat/rest-typings@7.1.0-rc.0
  - @rocket.chat/models@1.0.1-rc.0

  </details>

## 0.7.1

### Patch Changes

- ([#33346](https://github.com/RocketChat/Rocket.Chat/pull/33346)) Implements integration with FreeSwitch to enable VoIP calls for team collaboration workspaces

- ([#33328](https://github.com/RocketChat/Rocket.Chat/pull/33328)) Allows authorized users to reset the encryption key for end-to-end encrypted rooms. This aims to prevent situations where all users of a room have lost the encryption key, and as such, the access to the room.

- <details><summary>Updated dependencies [3395c8290b, 6b5b91fd14, d1e14a0a85, 687f1efd5f, bcacbb1cee, b167db0b37, f4365b7dd4, b338807d76, bf05700542, debd3ffa22, 1bdfd201b1, 3ea02d3cc1, e3629e065b, b19ae4dbc7, 03d148524b, 3f9c3f1f52, 81998f3450, 2bc9692de0, 50943a02e8, 509143d6dd, fa501ecb53]:</summary>
  - @rocket.chat/rest-typings@7.0.0
  - @rocket.chat/ui-kit@0.37.0
  - @rocket.chat/core-typings@7.0.0
  - @rocket.chat/models@1.0.0

  </details>

## 0.7.1-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.6
  - @rocket.chat/rest-typings@7.0.0-rc.6
  - @rocket.chat/models@1.0.0-rc.6

  </details>

## 0.7.1-rc.5

### Patch Changes

- <details><summary>Updated dependencies [d1e14a0a85, bf05700542, 1bdfd201b1, 2bc9692de0]:</summary>
  - @rocket.chat/rest-typings@7.0.0-rc.5
  - @rocket.chat/core-typings@7.0.0-rc.5
  - @rocket.chat/models@1.0.0-rc.5

  </details>

## 0.7.1-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.4
  - @rocket.chat/rest-typings@7.0.0-rc.4
  - @rocket.chat/models@1.0.0-rc.4

  </details>

## 0.7.1-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.3
  - @rocket.chat/rest-typings@7.0.0-rc.3
  - @rocket.chat/models@1.0.0-rc.3

  </details>

## 0.7.1-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.2
  - @rocket.chat/rest-typings@7.0.0-rc.2
  - @rocket.chat/models@1.0.0-rc.2

  </details>

## 0.7.1-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.0.0-rc.1
  - @rocket.chat/rest-typings@7.0.0-rc.1
  - @rocket.chat/models@1.0.0-rc.1

  </details>

## 0.7.1-rc.0

### Patch Changes

- ([#33346](https://github.com/RocketChat/Rocket.Chat/pull/33346)) Implements integration with FreeSwitch to enable VoIP calls for team collaboration workspaces

- ([#33328](https://github.com/RocketChat/Rocket.Chat/pull/33328)) Allows authorized users to reset the encryption key for end-to-end encrypted rooms. This aims to prevent situations where all users of a room have lost the encryption key, and as such, the access to the room.

- <details><summary>Updated dependencies [3395c8290b, 6b5b91fd14, 7726d68374, 687f1efd5f, bcacbb1cee, b167db0b37, f4365b7dd4, b338807d76, debd3ffa22, 3ea02d3cc1, e3629e065b, b19ae4dbc7, 03d148524b, 3f9c3f1f52, 81998f3450, 50943a02e8, 509143d6dd, fa501ecb53]:</summary>
  - @rocket.chat/rest-typings@7.0.0-rc.0
  - @rocket.chat/core-typings@7.0.0-rc.0
  - @rocket.chat/ui-kit@0.37.0-rc.0
  - @rocket.chat/models@1.0.0-rc.0

  </details>

## 0.7.0

### Minor Changes

- ([#33011](https://github.com/RocketChat/Rocket.Chat/pull/33011)) Return `parent` and `team` information when calling `rooms.info` endpoint

- ([#33177](https://github.com/RocketChat/Rocket.Chat/pull/33177)) New `teams.listChildren` endpoint that allows users listing rooms & discussions from teams. Only the discussions from the team's main room are returned.

- ([#33225](https://github.com/RocketChat/Rocket.Chat/pull/33225)) Implemented new feature preview for Sidepanel

### Patch Changes

- <details><summary>Updated dependencies [9a38c8e13f, 9eaefdc892, 274f4f5881, 532f08819e, 79c16d315a, 927710d778, 3a161c4310, 12d6307998]:</summary>
  - @rocket.chat/rest-typings@6.13.0
  - @rocket.chat/core-typings@6.13.0
  - @rocket.chat/message-parser@0.31.31
  - @rocket.chat/models@0.3.0

  </details>

## 0.7.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.6
  - @rocket.chat/rest-typings@6.13.0-rc.6
  - @rocket.chat/models@0.3.0-rc.6

  </details>

## 0.7.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.5
  - @rocket.chat/rest-typings@6.13.0-rc.5
  - @rocket.chat/models@0.3.0-rc.5

  </details>

## 0.7.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.4
  - @rocket.chat/rest-typings@6.13.0-rc.4
  - @rocket.chat/models@0.3.0-rc.4

  </details>

## 0.7.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.3
  - @rocket.chat/rest-typings@6.13.0-rc.3
  - @rocket.chat/models@0.3.0-rc.3

  </details>

## 0.7.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.2
  - @rocket.chat/rest-typings@6.13.0-rc.2
  - @rocket.chat/models@0.3.0-rc.2

  </details>

## 0.7.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.13.0-rc.1
  - @rocket.chat/rest-typings@6.13.0-rc.1
  - @rocket.chat/models@0.3.0-rc.1

  </details>

## 0.7.0-rc.0

### Minor Changes

- ([#33011](https://github.com/RocketChat/Rocket.Chat/pull/33011)) Return `parent` and `team` information when calling `rooms.info` endpoint

- ([#33177](https://github.com/RocketChat/Rocket.Chat/pull/33177)) New `teams.listChildren` endpoint that allows users listing rooms & discussions from teams. Only the discussions from the team's main room are returned.

- ([#33225](https://github.com/RocketChat/Rocket.Chat/pull/33225)) Implemented new feature preview for Sidepanel

### Patch Changes

- <details><summary>Updated dependencies [9a38c8e13f, 9eaefdc892, 274f4f5881, 532f08819e, 79c16d315a, 927710d778, 3a161c4310, 12d6307998]:</summary>
  - @rocket.chat/rest-typings@6.13.0-rc.0
  - @rocket.chat/core-typings@6.13.0-rc.0
  - @rocket.chat/message-parser@0.31.30-rc.0
  - @rocket.chat/models@0.3.0-rc.0

  </details>

## 0.6.1

### Patch Changes

- <details><summary>Updated dependencies [3cbb9f6252]:</summary>
  - @rocket.chat/message-parser@0.31.30
  - @rocket.chat/core-typings@6.12.1
  - @rocket.chat/rest-typings@6.12.1
  - @rocket.chat/models@0.2.4

  </details>

## 0.6.0

### Minor Changes

- ([#32868](https://github.com/RocketChat/Rocket.Chat/pull/32868)) Added `sidepanel` field to `teams.create` and `rooms.saveRoomSettings` endpoints

### Patch Changes

- <details><summary>Updated dependencies [c11f3722df, b764c415dc, 7937ff741a, 58c0efc732, e28be46db7, 58c0efc732]:</summary>
  - @rocket.chat/ui-kit@0.36.1
  - @rocket.chat/rest-typings@6.12.0
  - @rocket.chat/core-typings@6.12.0
  - @rocket.chat/models@0.2.3

  </details>

## 0.6.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.6
  - @rocket.chat/rest-typings@6.12.0-rc.6
  - @rocket.chat/models@0.2.3-rc.6

  </details>

## 0.6.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.5
  - @rocket.chat/rest-typings@6.12.0-rc.5
  - @rocket.chat/models@0.2.3-rc.5

  </details>

## 0.6.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.4
  - @rocket.chat/rest-typings@6.12.0-rc.4
  - @rocket.chat/models@0.2.3-rc.4

  </details>

## 0.6.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.3
  - @rocket.chat/rest-typings@6.12.0-rc.3
  - @rocket.chat/models@0.2.2-rc.3

  </details>

## 0.6.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.2
  - @rocket.chat/rest-typings@6.12.0-rc.2
  - @rocket.chat/models@0.2.2-rc.2

  </details>

## 0.6.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.12.0-rc.1
  - @rocket.chat/rest-typings@6.12.0-rc.1
  - @rocket.chat/models@0.2.2-rc.1

  </details>

## 0.6.0-rc.0

### Minor Changes

- ([#32868](https://github.com/RocketChat/Rocket.Chat/pull/32868)) Added `sidepanel` field to `teams.create` and `rooms.saveRoomSettings` endpoints

### Patch Changes

- <details><summary>Updated dependencies [c11f3722df, b764c415dc, 7937ff741a, 58c0efc732, e28be46db7, 58c0efc732]:</summary>
  - @rocket.chat/ui-kit@0.36.1-rc.0
  - @rocket.chat/rest-typings@6.12.0-rc.0
  - @rocket.chat/core-typings@6.12.0-rc.0
  - @rocket.chat/models@0.2.1-rc.0

  </details>

## 0.5.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.2
  - @rocket.chat/rest-typings@6.11.2
  - @rocket.chat/models@0.2.2
  </details>

## 0.5.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.1
  - @rocket.chat/rest-typings@6.11.1
  - @rocket.chat/models@0.2.1

  </details>

## 0.5.0

### Minor Changes

- ([#32752](https://github.com/RocketChat/Rocket.Chat/pull/32752)) Added system messages support for Omnichannel PDF transcripts and email transcripts. Currently these transcripts don't render system messages and is shown as an empty message in PDF/email. This PR adds this support for all valid livechat system messages.

  Also added a new setting under transcripts, to toggle the inclusion of system messages in email and PDF transcripts.

- ([#32793](https://github.com/RocketChat/Rocket.Chat/pull/32793)) New Feature: Video Conference Persistent Chat.
  This feature provides a discussion id for conference provider apps to store the chat messages exchanged during the conferences, so that those users may then access those messages again at any time through Rocket.Chat.

### Patch Changes

- ([#32752](https://github.com/RocketChat/Rocket.Chat/pull/32752)) Reduced time on generation of PDF transcripts. Earlier Rocket.Chat was fetching the required translations everytime a PDF transcript was requested, this process was async and was being unnecessarily being performed on every pdf transcript request. This PR improves this and now the translations are loaded at the start and kept in memory to process further pdf transcripts requests. This reduces the time of asynchronously fetching translations again and again.

- ([#32719](https://github.com/RocketChat/Rocket.Chat/pull/32719)) Added the `user` param to apps-engine update method call, allowing apps' new `onUpdate` hook to know who triggered the update.

- <details><summary>Updated dependencies [2d89a0c448, 24f7df4894, 264d7d5496, b8e5887fb9]:</summary>
  - @rocket.chat/core-typings@6.11.0
  - @rocket.chat/models@0.2.0
  - @rocket.chat/ui-kit@0.36.0
  - @rocket.chat/rest-typings@6.11.0

  </details>

## 0.5.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.6
  - @rocket.chat/rest-typings@6.11.0-rc.6
  - @rocket.chat/models@0.2.0-rc.6

  </details>

## 0.5.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.5
  - @rocket.chat/rest-typings@6.11.0-rc.5
  - @rocket.chat/models@0.2.0-rc.5

  </details>

## 0.5.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.4
  - @rocket.chat/rest-typings@6.11.0-rc.4
  - @rocket.chat/models@0.2.0-rc.4

  </details>

## 0.5.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.3
  - @rocket.chat/rest-typings@6.11.0-rc.3
  - @rocket.chat/models@0.2.0-rc.3

  </details>

## 0.5.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.2
  - @rocket.chat/rest-typings@6.11.0-rc.2
  - @rocket.chat/models@0.2.0-rc.2

  </details>

## 0.5.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.1
  - @rocket.chat/rest-typings@6.11.0-rc.1
  - @rocket.chat/models@0.2.0-rc.1

  </details>

## 0.5.0-rc.0

### Minor Changes

- ([#32752](https://github.com/RocketChat/Rocket.Chat/pull/32752)) Added system messages support for Omnichannel PDF transcripts and email transcripts. Currently these transcripts don't render system messages and is shown as an empty message in PDF/email. This PR adds this support for all valid livechat system messages.

  Also added a new setting under transcripts, to toggle the inclusion of system messages in email and PDF transcripts.

- ([#32793](https://github.com/RocketChat/Rocket.Chat/pull/32793)) New Feature: Video Conference Persistent Chat.
  This feature provides a discussion id for conference provider apps to store the chat messages exchanged during the conferences, so that those users may then access those messages again at any time through Rocket.Chat.

### Patch Changes

- ([#32752](https://github.com/RocketChat/Rocket.Chat/pull/32752)) Reduced time on generation of PDF transcripts. Earlier Rocket.Chat was fetching the required translations everytime a PDF transcript was requested, this process was async and was being unnecessarily being performed on every pdf transcript request. This PR improves this and now the translations are loaded at the start and kept in memory to process further pdf transcripts requests. This reduces the time of asynchronously fetching translations again and again.

- ([#32719](https://github.com/RocketChat/Rocket.Chat/pull/32719)) Added the `user` param to apps-engine update method call, allowing apps' new `onUpdate` hook to know who triggered the update.

- <details><summary>Updated dependencies [2d89a0c448, 24f7df4894, 264d7d5496, b8e5887fb9]:</summary>
  - @rocket.chat/core-typings@6.11.0-rc.0
  - @rocket.chat/models@0.2.0-rc.0
  - @rocket.chat/ui-kit@0.36.0-rc.0
  - @rocket.chat/rest-typings@6.11.0-rc.0

  </details>

## 0.4.2

### Patch Changes

- ([#32935](https://github.com/RocketChat/Rocket.Chat/pull/32935)) Fixed an issue that prevented apps from being updated or uninstalled in some cases

- ([#32935](https://github.com/RocketChat/Rocket.Chat/pull/32935)) Fixed an issue that prevented apps from handling errors during execution in some cases

- ([#32935](https://github.com/RocketChat/Rocket.Chat/pull/32935)) Improved Apps-Engine installation to prevent start up errors on manual installation setups

- ([#32935](https://github.com/RocketChat/Rocket.Chat/pull/32935)) Fixed an issue that caused the video conference button on rooms to not recognize a video conference provider app in some cases

- <details><summary>Updated dependencies [ca6a9d8de8, ca6a9d8de8, ca6a9d8de8, ca6a9d8de8]:</summary>
  - @rocket.chat/core-typings@6.10.2
  - @rocket.chat/rest-typings@6.10.2
  - @rocket.chat/models@0.1.2

  </details>

## 0.4.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.1
  - @rocket.chat/rest-typings@6.10.1
  - @rocket.chat/models@0.1.1

  </details>

## 0.4.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [a565999ae0, 1240c874a5, 5f95c4ec6b, 495628bce0, f75a2cb4bb, 07c4ca0621, 4f72d62aa7, dfa49bdbb2]:</summary>
  - @rocket.chat/ui-kit@0.35.0
  - @rocket.chat/core-typings@6.10.0
  - @rocket.chat/rest-typings@6.10.0
  - @rocket.chat/models@0.1.0

  </details>

## 0.4.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.7
  - @rocket.chat/rest-typings@6.10.0-rc.7
  - @rocket.chat/models@0.1.0-rc.7

  </details>

## 0.4.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.6
  - @rocket.chat/rest-typings@6.10.0-rc.6
  - @rocket.chat/models@0.1.0-rc.6

  </details>

## 0.4.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.5
  - @rocket.chat/rest-typings@6.10.0-rc.5
  - @rocket.chat/models@0.1.0-rc.5

  </details>

## 0.4.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.4
  - @rocket.chat/rest-typings@6.10.0-rc.4
  - @rocket.chat/models@0.1.0-rc.4

  </details>

## 0.4.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.3
  - @rocket.chat/rest-typings@6.10.0-rc.3
  - @rocket.chat/models@0.1.0-rc.3

  </details>

## 0.4.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.2
  - @rocket.chat/rest-typings@6.10.0-rc.2
  - @rocket.chat/models@0.1.0-rc.2

  </details>

## 0.4.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.10.0-rc.1
  - @rocket.chat/rest-typings@6.10.0-rc.1
  - @rocket.chat/models@0.1.0-rc.1

  </details>

## 0.4.0-rc.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [a565999ae0, 1240c874a5, 5f95c4ec6b, 495628bce0, f75a2cb4bb, 07c4ca0621, 4f72d62aa7, dfa49bdbb2]:</summary>
  - @rocket.chat/ui-kit@0.35.0-rc.0
  - @rocket.chat/core-typings@6.10.0-rc.0
  - @rocket.chat/rest-typings@6.10.0-rc.0
  - @rocket.chat/models@0.1.0-rc.0

## 0.3.18

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.3
  - @rocket.chat/rest-typings@6.9.3
  - @rocket.chat/models@0.0.42

  </details>

## 0.3.17

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.2
  - @rocket.chat/rest-typings@6.9.2
  - @rocket.chat/models@0.0.41

  </details>

## 0.3.16

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.1
  - @rocket.chat/rest-typings@6.9.1
  - @rocket.chat/models@0.0.40

  </details>

## 0.3.15

### Patch Changes

- ([#32311](https://github.com/RocketChat/Rocket.Chat/pull/32311)) Fixed multiple issues with PDF generation logic when a quoted message was too big to fit in one single page. This was causing an internal infinite loop within the library (as it tried to make it fit, failing and then trying to fit on next page where the same happened thus causing a loop).
  The library was not able to break down some nested views and thus was trying to fit the whole quote on one single page. Logic was updated to allow wrapping of the contents when messages are quoted (so they can span multiple lines) and removed a bunch of unnecesary views from the code.
- ([#32318](https://github.com/RocketChat/Rocket.Chat/pull/32318)) Fixed error handling for files bigger than NATS max allowed payload. This should prevent PDFs from erroring out when generating from rooms that contain heavy images.

- <details><summary>Updated dependencies [ff4e396416, f83bd56cc5, ee5cdfc367, 70ab2a7b7b]:</summary>
  - @rocket.chat/core-typings@6.9.0
  - @rocket.chat/rest-typings@6.9.0
  - @rocket.chat/ui-kit@0.34.0
  - @rocket.chat/models@0.0.39

  </details>

## 0.3.15-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.0-rc.2
  - @rocket.chat/rest-typings@6.9.0-rc.2
  - @rocket.chat/models@0.0.39-rc.2

  </details>

## 0.3.15-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.9.0-rc.1
  - @rocket.chat/rest-typings@6.9.0-rc.1
  - @rocket.chat/models@0.0.39-rc.1

  </details>

## 0.3.15-rc.0

### Patch Changes

- ([#32311](https://github.com/RocketChat/Rocket.Chat/pull/32311)) Fixed multiple issues with PDF generation logic when a quoted message was too big to fit in one single page. This was causing an internal infinite loop within the library (as it tried to make it fit, failing and then trying to fit on next page where the same happened thus causing a loop).
  The library was not able to break down some nested views and thus was trying to fit the whole quote on one single page. Logic was updated to allow wrapping of the contents when messages are quoted (so they can span multiple lines) and removed a bunch of unnecesary views from the code.
- ([#32318](https://github.com/RocketChat/Rocket.Chat/pull/32318)) Fixed error handling for files bigger than NATS max allowed payload. This should prevent PDFs from erroring out when generating from rooms that contain heavy images.

- <details><summary>Updated dependencies [ff4e396416, f83bd56cc5, ee5cdfc367, 70ab2a7b7b]:</summary>
  - @rocket.chat/core-typings@6.9.0-rc.0
  - @rocket.chat/rest-typings@6.9.0-rc.0
  - @rocket.chat/ui-kit@0.34.0-rc.0
  - @rocket.chat/models@0.0.39-rc.0

  </details>

## 0.3.14

### Patch Changes

- ([#32374](https://github.com/RocketChat/Rocket.Chat/pull/32374)) Fixed an issue with some apps that didn't implement executeViewCloseHandler. This causes opened modals to be open forever on UI (unless Esc was clicked). This is because when the UI attempts to close it, it calls the aforementioned handler, and since it didn't exist, apps engine errored out.

  This returned an empty response to the UI, which ignored the response and continued to show the view.

- ([#32230](https://github.com/RocketChat/Rocket.Chat/pull/32230)) Fixed a problem that caused OTR Session messages' to not being transmitted from one peer to another when running Rocket.Chat as microservices. This was caused by a legacy streamer that tried to use the websocket directly, which works on monolith but doesn't on microservices, cause these events are routed through DDP Streamer service.

- <details><summary>Updated dependencies [845fd64f45, c47a8e3514, 9a6a7d0a40, 845fd64f45, b94ca7c30b, 9902554388, 4aba7c8a26]:</summary>
  - @rocket.chat/rest-typings@6.8.0
  - @rocket.chat/core-typings@6.8.0
  - @rocket.chat/models@0.0.38
  - @rocket.chat/message-parser@0.31.29
  - @rocket.chat/ui-kit@0.33.0

  </details>

## 0.3.14-rc.2

### Patch Changes

- ([#32374](https://github.com/RocketChat/Rocket.Chat/pull/32374)) Fixed an issue with some apps that didn't implement executeViewCloseHandler. This causes opened modals to be open forever on UI (unless Esc was clicked). This is because when the UI attempts to close it, it calls the aforementioned handler, and since it didn't exist, apps engine errored out.

  This returned an empty response to the UI, which ignored the response and continued to show the view.

- <details><summary>Updated dependencies [b94ca7c30b]:</summary>
  - @rocket.chat/core-typings@6.8.0-rc.2
  - @rocket.chat/rest-typings@6.8.0-rc.2
  - @rocket.chat/models@0.0.38-rc.2

  </details>

## 0.3.14-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.8.0-rc.1
  - @rocket.chat/rest-typings@6.8.0-rc.1
  - @rocket.chat/models@0.0.37-rc.1

  </details>

## 0.3.14-rc.0

### Patch Changes

- ([#32230](https://github.com/RocketChat/Rocket.Chat/pull/32230)) Fixed a problem that caused OTR Session messages' to not being transmitted from one peer to another when running Rocket.Chat as microservices. This was caused by a legacy streamer that tried to use the websocket directly, which works on monolith but doesn't on microservices, cause these events are routed through DDP Streamer service.

- <details><summary>Updated dependencies [845fd64f45, c47a8e3514, 9a6a7d0a40, 845fd64f45, 9902554388, 4aba7c8a26]:</summary>
  - @rocket.chat/rest-typings@6.8.0-rc.0
  - @rocket.chat/core-typings@6.8.0-rc.0
  - @rocket.chat/models@0.0.36-rc.0
  - @rocket.chat/message-parser@0.31.29
  - @rocket.chat/ui-kit@0.33.0

## 0.3.13

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.2
  - @rocket.chat/rest-typings@6.7.2
  - @rocket.chat/models@0.0.37

  </details>

## 0.3.12

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.1
  - @rocket.chat/rest-typings@6.7.1
  - @rocket.chat/models@0.0.36

  </details>

## 0.3.11

### Patch Changes

- ([#31927](https://github.com/RocketChat/Rocket.Chat/pull/31927)) `stopped` lifecycle method was unexpectedly synchronous when using microservices, causing our code to create race conditions.

- <details><summary>Updated dependencies [b9ef630816, 3eb4dd7f50, d1b1ffe9e5, b9e897a8f5, 5ad65ff3da, e203c40471]:</summary>
  - @rocket.chat/core-typings@6.7.0
  - @rocket.chat/rest-typings@6.7.0
  - @rocket.chat/message-parser@0.31.29
  - @rocket.chat/models@0.0.35
  - @rocket.chat/ui-kit@0.33.0

  </details>

## 0.3.11-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.4
  - @rocket.chat/rest-typings@6.7.0-rc.4
  - @rocket.chat/models@0.0.35-rc.4

  </details>

## 0.3.11-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.3
  - @rocket.chat/rest-typings@6.7.0-rc.3
  - @rocket.chat/models@0.0.35-rc.3

  </details>

## 0.3.11-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.2
  - @rocket.chat/rest-typings@6.7.0-rc.2
  - @rocket.chat/models@0.0.35-rc.2

  </details>

## 0.3.11-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.1
  - @rocket.chat/rest-typings@6.7.0-rc.1
  - @rocket.chat/models@0.0.35-rc.1

  </details>

## 0.3.11-rc.0

### Patch Changes

- ([#31927](https://github.com/RocketChat/Rocket.Chat/pull/31927)) `stopped` lifecycle method was unexpectedly synchronous when using microservices, causing our code to create race conditions.

- <details><summary>Updated dependencies [b9ef630816, 3eb4dd7f50, d1b1ffe9e5, b9e897a8f5, 5ad65ff3da, e203c40471]:</summary>
  - @rocket.chat/core-typings@6.7.0-rc.0
  - @rocket.chat/rest-typings@6.7.0-rc.0
  - @rocket.chat/message-parser@0.31.29-rc.0
  - @rocket.chat/models@0.0.35-rc.0
  - @rocket.chat/ui-kit@0.33.0

  </details>

## 0.3.10

### Patch Changes

- <details><summary>Updated dependencies [ada096901a]:</summary>
  - @rocket.chat/models@0.0.34
  - @rocket.chat/core-typings@6.6.6
  - @rocket.chat/rest-typings@6.6.6

  </details>

## 0.3.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.5
  - @rocket.chat/rest-typings@6.6.5
  - @rocket.chat/models@0.0.33

  </details>

## 0.3.8

### Patch Changes

- ([#31927](https://github.com/RocketChat/Rocket.Chat/pull/31927)) `stopped` lifecycle method was unexpectedly synchronous when using microservices, causing our code to create race conditions.

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.4
  - @rocket.chat/rest-typings@6.6.4
  - @rocket.chat/models@0.0.32

  </details>

## 0.3.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.3
  - @rocket.chat/rest-typings@6.6.3
  - @rocket.chat/models@0.0.31

  </details>

## 0.3.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.2
  - @rocket.chat/rest-typings@6.6.2
  - @rocket.chat/models@0.0.30

  </details>

## 0.3.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.1
  - @rocket.chat/rest-typings@6.6.1
  - @rocket.chat/models@0.0.29

  </details>

## 0.3.4

### Patch Changes

- ([#31138](https://github.com/RocketChat/Rocket.Chat/pull/31138)) feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo

- ([#31349](https://github.com/RocketChat/Rocket.Chat/pull/31349) by [@Subhojit-Dey1234](https://github.com/Subhojit-Dey1234)) feat: Implemented InlineCode handling in Bold, Italic and Strike

- ([#31371](https://github.com/RocketChat/Rocket.Chat/pull/31371)) Fixed an issue that caused login buttons to not be reactively removed from the login page when the related authentication service was disabled by an admin.

- <details><summary>Updated dependencies [b223cbde14, dbb08ef948, 748e57984d, 7c6198f49f, fdd9852079, 2260c04ec6, b4b2cd20a8]:</summary>
  - @rocket.chat/ui-kit@0.33.0
  - @rocket.chat/core-typings@6.6.0
  - @rocket.chat/rest-typings@6.6.0
  - @rocket.chat/models@0.0.28

  </details>

## 0.3.4-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.0-rc.7
  - @rocket.chat/rest-typings@6.6.0-rc.7
  - @rocket.chat/models@0.0.28-rc.7

  </details>

## 0.3.4-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.0-rc.6
  - @rocket.chat/rest-typings@6.6.0-rc.6
  - @rocket.chat/models@0.0.28-rc.6

  </details>

## 0.3.4-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@6.6.0-rc.5
  - @rocket.chat/rest-typings@6.6.0-rc.5
  - @rocket.chat/models@0.0.28-rc.5

  </details>

## 0.3.4-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.4
- @rocket.chat/rest-typings@6.6.0-rc.4
- @rocket.chat/models@0.0.28-rc.4

## 0.3.4-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.3
- @rocket.chat/rest-typings@6.6.0-rc.3
- @rocket.chat/models@0.0.28-rc.3

## 0.3.4-rc.2

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.2
- @rocket.chat/rest-typings@6.6.0-rc.2
- @rocket.chat/models@0.0.28-rc.2

## 0.3.4-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.6.0-rc.1
- @rocket.chat/rest-typings@6.6.0-rc.1
- @rocket.chat/models@0.0.28-rc.1

## 0.3.4-rc.0

### Patch Changes

- b223cbde14: feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo
- dbb08ef948: feat: Implemented InlineCode handling in Bold, Italic and Strike
- 9a6e9b4e28: Fixed an issue that caused login buttons to not be reactively removed from the login page when the related authentication service was disabled by an admin.
- Updated dependencies [b223cbde14]
- Updated dependencies [dbb08ef948]
- Updated dependencies [748e57984d]
- Updated dependencies [7c6198f49f]
- Updated dependencies [fdd9852079]
- Updated dependencies [2260c04ec6]
- Updated dependencies [b4b2cd20a8]
  - @rocket.chat/ui-kit@0.33.0-rc.0
  - @rocket.chat/core-typings@6.6.0-rc.0
  - @rocket.chat/rest-typings@6.6.0-rc.0
  - @rocket.chat/models@0.0.28-rc.0

## 0.3.3

### Patch Changes

- @rocket.chat/core-typings@6.5.3
- @rocket.chat/rest-typings@6.5.3
- @rocket.chat/models@0.0.27

## 0.3.2

### Patch Changes

- @rocket.chat/core-typings@6.5.2
- @rocket.chat/rest-typings@6.5.2
- @rocket.chat/models@0.0.26

## 0.3.1

### Patch Changes

- Updated dependencies [c2b224fd82]
- Updated dependencies [c2b224fd82]
  - @rocket.chat/rest-typings@6.5.1
  - @rocket.chat/core-typings@6.5.1
  - @rocket.chat/models@0.0.25

## 0.3.0

### Minor Changes

- 5f81a0f3cb: Implemented the License library, it is used to handle the functionality like expiration date, modules, limits, etc.
  Also added a version v3 of the license, which contains an extended list of features.
  v2 is still supported, since we convert it to v3 on the fly.

### Patch Changes

- 5b9d6883bf: feat: Improve UI when MAC limits are reached
  feat: Limit endpoints on MAC limit reached
- Updated dependencies [dea1fe9191]
- Updated dependencies [c0ef13a0bf]
- Updated dependencies [5b9d6883bf]
- Updated dependencies [92613680b7]
- Updated dependencies [ec1b2b9846]
- Updated dependencies [a98f3ff303]
- Updated dependencies [5f81a0f3cb]
- Updated dependencies [dea1fe9191]
  - @rocket.chat/core-typings@6.5.0
  - @rocket.chat/rest-typings@6.5.0
  - @rocket.chat/models@0.0.24

## 0.3.0-rc.19

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.19
- @rocket.chat/rest-typings@6.5.0-rc.19
- @rocket.chat/models@0.0.24-rc.12

## 0.3.0-rc.18

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.18
- @rocket.chat/rest-typings@6.5.0-rc.18
- @rocket.chat/models@0.0.24-rc.11

## 0.3.0-rc.17

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.17
- @rocket.chat/rest-typings@6.5.0-rc.17
- @rocket.chat/models@0.0.24-rc.10

## 0.3.0-rc.16

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.16
- @rocket.chat/rest-typings@6.5.0-rc.16
- @rocket.chat/models@0.0.24-rc.9

## 0.3.0-rc.15

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.15
- @rocket.chat/rest-typings@6.5.0-rc.15
- @rocket.chat/models@0.0.24-rc.8

## 0.3.0-rc.14

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.14
- @rocket.chat/rest-typings@6.5.0-rc.14
- @rocket.chat/models@0.0.24-rc.7

## 0.3.0-rc.13

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.13
- @rocket.chat/rest-typings@6.5.0-rc.13
- @rocket.chat/models@0.0.24-rc.6

## 0.3.0-rc.12

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.12
- @rocket.chat/rest-typings@6.5.0-rc.12
- @rocket.chat/models@0.0.24-rc.5

## 0.3.0-rc.11

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.11
- @rocket.chat/rest-typings@6.5.0-rc.11
- @rocket.chat/models@0.0.24-rc.4

## 0.3.0-rc.10

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.10
- @rocket.chat/rest-typings@6.5.0-rc.10
- @rocket.chat/models@0.0.24-rc.3

## 0.3.0-rc.9

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.9
- @rocket.chat/rest-typings@6.5.0-rc.9
- @rocket.chat/models@0.0.24-rc.2

## 0.3.0-rc.8

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.8
- @rocket.chat/rest-typings@6.5.0-rc.8
- @rocket.chat/models@0.0.24-rc.1

## 0.3.0-rc.7

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.7
- @rocket.chat/rest-typings@6.5.0-rc.7
- @rocket.chat/models@0.0.21-rc.7

## 0.3.0-rc.6

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.6
- @rocket.chat/rest-typings@6.5.0-rc.6
- @rocket.chat/models@0.0.21-rc.6

## 0.3.0-rc.5

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.5
- @rocket.chat/rest-typings@6.5.0-rc.5
- @rocket.chat/models@0.0.21-rc.5

## 0.3.0-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.4
- @rocket.chat/rest-typings@6.5.0-rc.4
- @rocket.chat/models@0.0.21-rc.4

## 0.3.0-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.3
- @rocket.chat/rest-typings@6.5.0-rc.3
- @rocket.chat/models@0.0.21-rc.3

## 0.3.0-rc.2

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.2
- @rocket.chat/rest-typings@6.5.0-rc.2
- @rocket.chat/models@0.0.21-rc.2

## 0.3.0-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.5.0-rc.1
- @rocket.chat/rest-typings@6.5.0-rc.1
- @rocket.chat/models@0.0.21-rc.1

## 0.3.0-rc.0

### Minor Changes

- 5f81a0f3cb: Implemented the License library, it is used to handle the functionality like expiration date, modules, limits, etc.
  Also added a version v3 of the license, which contains an extended list of features.
  v2 is still supported, since we convert it to v3 on the fly.

### Patch Changes

- 5b9d6883bf: feat: Improve UI when MAC limits are reached
  feat: Limit endpoints on MAC limit reached
- Updated dependencies [dea1fe9191]
- Updated dependencies [c0ef13a0bf]
- Updated dependencies [5b9d6883bf]
- Updated dependencies [92613680b7]
- Updated dependencies [ec1b2b9846]
- Updated dependencies [a98f3ff303]
- Updated dependencies [5f81a0f3cb]
- Updated dependencies [dea1fe9191]
  - @rocket.chat/core-typings@6.5.0-rc.0
  - @rocket.chat/rest-typings@6.5.0-rc.0
  - @rocket.chat/models@0.0.21-rc.0

## 0.2.8

### Patch Changes

- @rocket.chat/core-typings@6.4.8
- @rocket.chat/rest-typings@6.4.8
- @rocket.chat/models@0.0.23

## 0.2.7

### Patch Changes

- @rocket.chat/core-typings@6.4.7
- @rocket.chat/rest-typings@6.4.7
- @rocket.chat/models@0.0.22

## 0.2.6

### Patch Changes

- @rocket.chat/core-typings@6.4.6
- @rocket.chat/rest-typings@6.4.6
- @rocket.chat/models@0.0.21

## 0.2.5

### Patch Changes

- @rocket.chat/core-typings@6.4.5
- @rocket.chat/rest-typings@6.4.5
- @rocket.chat/models@0.0.20

## 0.2.4

### Patch Changes

- @rocket.chat/core-typings@6.4.4
- @rocket.chat/rest-typings@6.4.4
- @rocket.chat/models@0.0.19

## 0.2.3

### Patch Changes

- @rocket.chat/core-typings@6.4.3
- @rocket.chat/rest-typings@6.4.3
- @rocket.chat/models@0.0.18

## 0.2.2

### Patch Changes

- @rocket.chat/core-typings@6.4.2
- @rocket.chat/rest-typings@6.4.2
- @rocket.chat/models@0.0.17

## 0.2.1

### Patch Changes

- @rocket.chat/core-typings@6.4.1
- @rocket.chat/rest-typings@6.4.1
- @rocket.chat/models@0.0.16

## 0.2.0

### Minor Changes

- 982ef6f459: Add new event to notify users directly about new banners
- 19aec23cda: New AddUser workflow for Federated Rooms

### Patch Changes

- Updated dependencies [239a34e877]
- Updated dependencies [203304782f]
- Updated dependencies [4186eecf05]
- Updated dependencies [2db32f0d4a]
- Updated dependencies [ba24f3c21f]
- Updated dependencies [19aec23cda]
- Updated dependencies [ebab8c4dd8]
- Updated dependencies [357a3a50fa]
- Updated dependencies [1041d4d361]
- Updated dependencies [61128364d6]
- Updated dependencies [9496f1eb97]
- Updated dependencies [d45365436e]
- Updated dependencies [93d4912e17]
  - @rocket.chat/core-typings@6.4.0
  - @rocket.chat/rest-typings@6.4.0
  - @rocket.chat/models@0.0.15

## 0.2.0-rc.5

### Patch Changes

- Updated dependencies [1041d4d361]
  - @rocket.chat/core-typings@6.4.0-rc.5
  - @rocket.chat/rest-typings@6.4.0-rc.5
  - @rocket.chat/models@0.0.15-rc.5

## 0.2.0-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.4
- @rocket.chat/rest-typings@6.4.0-rc.4
- @rocket.chat/models@0.0.14-rc.4

## 0.2.0-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.3
- @rocket.chat/rest-typings@6.4.0-rc.3
- @rocket.chat/models@0.0.14-rc.3

## 0.2.0-rc.2

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.2
- @rocket.chat/rest-typings@6.4.0-rc.2
- @rocket.chat/models@0.0.14-rc.2

## 0.2.0-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.4.0-rc.1
- @rocket.chat/rest-typings@6.4.0-rc.1
- @rocket.chat/models@0.0.14-rc.1

## 0.2.0-rc.0

### Minor Changes

- 982ef6f459: Add new event to notify users directly about new banners
- 19aec23cda: New AddUser workflow for Federated Rooms

### Patch Changes

- Updated dependencies [239a34e877]
- Updated dependencies [203304782f]
- Updated dependencies [4186eecf05]
- Updated dependencies [2db32f0d4a]
- Updated dependencies [ba24f3c21f]
- Updated dependencies [19aec23cda]
- Updated dependencies [ebab8c4dd8]
- Updated dependencies [357a3a50fa]
- Updated dependencies [61128364d6]
- Updated dependencies [9496f1eb97]
- Updated dependencies [d45365436e]
- Updated dependencies [93d4912e17]
  - @rocket.chat/core-typings@6.4.0-rc.0
  - @rocket.chat/rest-typings@6.4.0-rc.0
  - @rocket.chat/models@0.0.11-rc.0

## 0.1.8

### Patch Changes

- @rocket.chat/core-typings@6.3.8
- @rocket.chat/rest-typings@6.3.8
- @rocket.chat/models@0.0.14

## 0.1.7

### Patch Changes

- @rocket.chat/core-typings@6.3.7
- @rocket.chat/rest-typings@6.3.7
- @rocket.chat/models@0.0.13

## 0.1.6

### Patch Changes

- @rocket.chat/core-typings@6.3.6
- @rocket.chat/rest-typings@6.3.6
- @rocket.chat/models@0.0.12

## 0.1.5

### Patch Changes

- @rocket.chat/models@0.0.11
- @rocket.chat/core-typings@6.3.5
- @rocket.chat/rest-typings@6.3.5

## 0.1.4

### Patch Changes

- @rocket.chat/models@0.0.10
- @rocket.chat/core-typings@6.3.4
- @rocket.chat/rest-typings@6.3.4

## 0.1.3

### Patch Changes

- @rocket.chat/core-typings@6.3.3
- @rocket.chat/rest-typings@6.3.3
- @rocket.chat/models@0.0.9

## 0.1.2

### Patch Changes

- @rocket.chat/core-typings@6.3.2
- @rocket.chat/rest-typings@6.3.2
- @rocket.chat/models@0.0.8

## 0.1.1

### Patch Changes

- @rocket.chat/core-typings@6.3.1
- @rocket.chat/rest-typings@6.3.1
- @rocket.chat/models@0.0.7

## 0.1.0

### Minor Changes

- 5e429d9c78: feat: Add setting to synchronize LDAP info on OAuth logins
- f379336951: Add new event to notify users directly about new banners
- 48ac55f4ea: Created new endpoints for creating users in bulk

### Patch Changes

- 9da856cc67: fix: Resume on-hold chat not working with max-chat's allowed per agent config
- Updated dependencies [e14ec50816]
- Updated dependencies [74aa677088]
- Updated dependencies [e006013e5f]
- Updated dependencies [e846d873b7]
- Updated dependencies [eecd9fc99a]
- Updated dependencies [6a474ff952]
- Updated dependencies [9da856cc67]
- Updated dependencies [f76d514341]
- Updated dependencies [12d97e16c2]
- Updated dependencies [0645f42e12]
- Updated dependencies [48ac55f4ea]
  - @rocket.chat/core-typings@6.3.0
  - @rocket.chat/rest-typings@6.3.0
  - @rocket.chat/models@0.0.6

## 0.1.0-rc.10

### Minor Changes

- f379336951: Add new event to notify users directly about new banners

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.10
- @rocket.chat/rest-typings@6.3.0-rc.10
- @rocket.chat/models@0.0.6-rc.10

## 0.1.0-rc.9

### Minor Changes

- 48ac55f4ea: Created new endpoints for creating users in bulk

### Patch Changes

- Updated dependencies [48ac55f4ea]
  - @rocket.chat/core-typings@6.3.0-rc.9
  - @rocket.chat/rest-typings@6.3.0-rc.9
  - @rocket.chat/models@0.0.6-rc.9

## 0.1.0-rc.8

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.8
- @rocket.chat/rest-typings@6.3.0-rc.8
- @rocket.chat/models@0.0.6-rc.8

## 0.1.0-rc.7

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.7
- @rocket.chat/rest-typings@6.3.0-rc.7
- @rocket.chat/models@0.0.6-rc.7

## 0.1.0-rc.6

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.6
- @rocket.chat/rest-typings@6.3.0-rc.6
- @rocket.chat/models@0.0.6-rc.6

## 0.1.0-rc.5

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.5
- @rocket.chat/rest-typings@6.3.0-rc.5
- @rocket.chat/models@0.0.6-rc.5

## 0.1.0-rc.4

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.4
- @rocket.chat/rest-typings@6.3.0-rc.4
- @rocket.chat/models@0.0.6-rc.4

## 0.1.0-rc.3

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.3
- @rocket.chat/rest-typings@6.3.0-rc.3
- @rocket.chat/models@0.0.6-rc.3

## 0.1.0-rc.2

### Patch Changes

- Updated dependencies [f76d514341]
  - @rocket.chat/rest-typings@6.3.0-rc.2
  - @rocket.chat/core-typings@6.3.0-rc.2
  - @rocket.chat/models@0.0.6-rc.2

## 0.1.0-rc.1

### Patch Changes

- @rocket.chat/core-typings@6.3.0-rc.1
- @rocket.chat/rest-typings@6.3.0-rc.1
- @rocket.chat/models@0.0.6-rc.1

## 0.1.0-rc.0

### Minor Changes

- 5e429d9c78: feat: Add setting to synchronize LDAP info on OAuth logins

## 0.0.5

### Patch Changes

- @rocket.chat/core-typings@6.2.10
- @rocket.chat/rest-typings@6.2.10
- @rocket.chat/models@0.0.5

## 0.0.4

### Patch Changes

- 9da856cc67: fix: Resume on-hold chat not working with max-chat's allowed per agent config
- Updated dependencies [e14ec50816]
- Updated dependencies [74aa677088]
- Updated dependencies [e006013e5f]
- Updated dependencies [e846d873b7]
- Updated dependencies [eecd9fc99a]
- Updated dependencies [6a474ff952]
- Updated dependencies [9da856cc67]
- Updated dependencies [12d97e16c2]
- Updated dependencies [0645f42e12]
  - @rocket.chat/core-typings@6.3.0-rc.0
  - @rocket.chat/rest-typings@6.3.0-rc.0
  - @rocket.chat/models@0.0.3-rc.0

## 0.0.2

### Patch Changes

- Updated dependencies []:
  - @rocket.chat/core-typings@6.2.6
  - @rocket.chat/rest-typings@6.2.6
  - @rocket.chat/models@0.0.2

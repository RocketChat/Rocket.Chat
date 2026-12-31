# @rocket.chat/models

## 3.2.0-rc.1

### Patch Changes

- ([#44630](https://github.com/RocketChat/Rocket.Chat/pull/44630)) Fixes `chat.syncMessages` pages that skipped messages updated or deleted in the same millisecond: the endpoint accepts compound `<ms>_<_id>` cursors, and orders deleted messages by deletion time. In the desktop app's local search of encrypted rooms, deleted messages and the names of removed files leave the index.

- <details><summary>Updated dependencies [7eec1adf7454af10038d5d3fa6ab5ae24c3a9b7f]:</summary>
  - @rocket.chat/model-typings@3.2.0-rc.1
  - @rocket.chat/core-typings@9.2.0-rc.1
  - @rocket.chat/rest-typings@9.2.0-rc.1

  </details>

## 3.2.0-rc.0

### Minor Changes

- ([#42724](https://github.com/RocketChat/Rocket.Chat/pull/42724)) Adds native video calls in Matrix-federated rooms: with `Federation_Service_MatrixRTC_Enabled` on, members of every homeserver in the room join the same call, each publishing on their own server's LiveKit, and Rocket.Chat and Element Call users see and hear each other, including raised hands and reactions

- ([#43988](https://github.com/RocketChat/Rocket.Chat/pull/43988)) Lets the room image gallery move to newer images, not only older ones, when it is opened from an image that is not the latest. `rooms.images` accepts `direction: 'newer'` to list the images uploaded after `startingFromId`, oldest first.

### Patch Changes

- ([#44070](https://github.com/RocketChat/Rocket.Chat/pull/44070)) Fixes omnichannel chats being assigned to a business unit instead of a department when a department name is also used by a business unit (for example, through visitor registration, inquiries, SMS, offline messages, or integrations); such chats were missing from the Current Chats department and unit filters

- ([#44068](https://github.com/RocketChat/Rocket.Chat/pull/44068)) Fixes a discussion started from a message inside another discussion not being listed in the parent channel it belongs to

- ([#44042](https://github.com/RocketChat/Rocket.Chat/pull/44042)) Fixes the Outlook contacts list showing the previous photo for up to an hour after a sync adds, changes or removes a contact's photo

- ([#43993](https://github.com/RocketChat/Rocket.Chat/pull/43993)) Fixes a deleted user's calendar events and Outlook calendar sync state staying in the database

- ([#43921](https://github.com/RocketChat/Rocket.Chat/pull/43921)) Fixes OAuth login services no longer getting the unique index on the service id of their users, which left every OAuth login scanning the users collection and allowed duplicate users for the same external account. Removing a custom OAuth service also removes its index

- ([#44235](https://github.com/RocketChat/Rocket.Chat/pull/44235)) Fixes outgoing webhooks on a `@username` that stopped firing after the user changed their username, and that fired for whoever took the old username afterwards

- ([#44255](https://github.com/RocketChat/Rocket.Chat/pull/44255)) Fixes reads sent to secondary members ignoring the `readPreferenceTags` set in the MongoDB connection string

- ([#44338](https://github.com/RocketChat/Rocket.Chat/pull/44338)) Fixes a thread reply sent with "Also send to channel" not marking the channel as unread for members who don't follow the thread

- ([#44106](https://github.com/RocketChat/Rocket.Chat/pull/44106)) Adds a new index to the CalendarEvent model so that the Outlook calendar sync does not read every event a user ever had in some queries.

- <details><summary>Updated dependencies [066790ffb8e5bef4b5d04280411056a52c3af1f9, 40cac0206778fe60a356714d17a154d64ec5b94e, 5ce096236dc797e68367d426f381c7ed44a64d5d, 2827cd1eaffbb599345eb6c86221e23426aa9feb, 252b9da97dfcb86847cfc89979082fa1859cd4aa, 746fc6fe81a3e3654fac431b15871b41ce9b179c, 58815c925c28e14d63c570151e12472053ac8339, 82f01ad1a303a877af8a0cb932479231edc42485, 65872262bb2e868a9bdfe522d01e6774b4cca308, 10f0d269e6706274a21650d21cddbaad822c44b6, 54acc30540137cabee6079ae7b19e856e44f796e, 245ac5d154089859e2b1e890b10e2a07a3e007ff, 0d2f4e862843560b353490231c33fe800e1cd711, d24d8e4a58ae65cc7362ffdb83596657a9aa352b, 94ecba685551918b25379bd883f0aeaaf7f61c06, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, b29f22ee7706e1296f86cd064bcc31098893d44d, ba1d9c409e0cdbcf538b7cc58ccf973ea3b0bbf9, 21c641fc23169830ff923a19268b1d896208a46d]:</summary>
  - @rocket.chat/core-typings@9.2.0-rc.0
  - @rocket.chat/rest-typings@9.2.0-rc.0
  - @rocket.chat/model-typings@3.2.0-rc.0
  - @rocket.chat/tools@0.6.1-rc.0

  </details>

## 3.1.0

### Minor Changes

- ([#41943](https://github.com/RocketChat/Rocket.Chat/pull/41943)) Adds a server-to-server Outlook integration: administrators configure one Exchange connection, through Microsoft Graph or on-premises EWS, instead of each user signing in from the desktop app. Calendars sync on the server and reach web, mobile and desktop alike, with contact sync following on the same connection.

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Keeps the UiKit modals, contextual bars and banners an app opens for a logged-in user on the server, so when the user submits or closes one the app receives the view as it sent it, with the values the user filled in.
  A submit with no record of the view (expired, or never recorded) is refused, and a close with no record never reaches the app. Views opened for a Livechat visitor are not recorded: the app receives the visitor's copy.
  For a view opened for a logged-in user, `private_metadata` stays on the server and never reaches the browser. A visitor's view keeps it.
- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Lets apps drive multi-step forms with UiKit modals. An app can push a modal on top of the current one (up to 3 stacked), close one or all of its modals, keep `private_metadata`, `callback_id` and `external_id` on a view, disable the submit button with `submit_disabled`, update a view by `external_id`, and drop stale updates through the view `hash`. `notifyOnClose` and `clearOnClose` are honored, and `viewClosed` now carries the `triggerId` so the app can open a modal in response.

### Patch Changes

- ([#43166](https://github.com/RocketChat/Rocket.Chat/pull/43166)) Fixes the ABAC user attribute sync updating accounts that are not linked to LDAP

- ([#43635](https://github.com/RocketChat/Rocket.Chat/pull/43635)) Fixes messages and thread replies from an ignored user marking the room or thread as unread and counting as mentions

- ([#43534](https://github.com/RocketChat/Rocket.Chat/pull/43534)) Adds the "Delete original discussion messages" retention policy setting. When it is off and "Do not prune discussion messages" is on, the prune keeps the message that starts each discussion, and its files. This applies to discussions that start after the update. When the prune deletes the file of a discussion's first message, quotes of that message in the discussion now show "File deleted".

- ([#43683](https://github.com/RocketChat/Rocket.Chat/pull/43683)) Fixes enabling a login service (OAuth, CAS, SAML or Apple) on a multi-instance deployment failing with a duplicate key error on some instances, which could leave SAML unconfigured on them

- ([#43993](https://github.com/RocketChat/Rocket.Chat/pull/43993)) Fixes a deleted user's calendar events and Outlook calendar sync state staying in the database

- ([#43732](https://github.com/RocketChat/Rocket.Chat/pull/43732)) Fixes the presence service crashing in microservices deployments when a user who belongs to many rooms connects or disconnects. Apps that listen to `IPostUserStatusChanged` again receive only the user's identity, roles and status fields, as before 8.6.0.

- ([#43339](https://github.com/RocketChat/Rocket.Chat/pull/43339)) Fixes the room image gallery showing images that were attached to the composer and removed without being sent

- <details><summary>Updated dependencies [9a6c98b451d84dd15d9cf7b628641b7bbb5924d1, 1cb836204af9f9e59b64db1dba9df53836e927a0, 46cba6391140d334aecbe764a0fc3341feb27ce9, e6ba4ca30f3b4352101f0aa35960c1d106363a55, 25a232e58bd49fa2cbad86f13a8e935c0a703170, fe0c8f942f64643988f6f0a089c4402fcdb5a55b, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/model-typings@3.1.0
  - @rocket.chat/core-typings@9.1.0
  - @rocket.chat/rest-typings@9.1.0
  - @rocket.chat/tools@0.6.0

  </details>

## 3.1.0-rc.0

### Minor Changes

- ([#41943](https://github.com/RocketChat/Rocket.Chat/pull/41943)) Adds a server-to-server Outlook integration: administrators configure one Exchange connection, through Microsoft Graph or on-premises EWS, instead of each user signing in from the desktop app. Calendars sync on the server and reach web, mobile and desktop alike, with contact sync following on the same connection.

- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Keeps the UiKit modals, contextual bars and banners an app opens for a logged-in user on the server, so when the user submits or closes one the app receives the view as it sent it, with the values the user filled in.
  A submit with no record of the view (expired, or never recorded) is refused, and a close with no record never reaches the app. Views opened for a Livechat visitor are not recorded: the app receives the visitor's copy.
  For a view opened for a logged-in user, `private_metadata` stays on the server and never reaches the browser. A visitor's view keeps it.
- ([#43485](https://github.com/RocketChat/Rocket.Chat/pull/43485)) Lets apps drive multi-step forms with UiKit modals. An app can push a modal on top of the current one (up to 3 stacked), close one or all of its modals, keep `private_metadata`, `callback_id` and `external_id` on a view, disable the submit button with `submit_disabled`, update a view by `external_id`, and drop stale updates through the view `hash`. `notifyOnClose` and `clearOnClose` are honored, and `viewClosed` now carries the `triggerId` so the app can open a modal in response.

### Patch Changes

- ([#43166](https://github.com/RocketChat/Rocket.Chat/pull/43166)) Fixes the ABAC user attribute sync updating accounts that are not linked to LDAP

- ([#43635](https://github.com/RocketChat/Rocket.Chat/pull/43635)) Fixes messages and thread replies from an ignored user marking the room or thread as unread and counting as mentions

- ([#43534](https://github.com/RocketChat/Rocket.Chat/pull/43534)) Adds the "Delete original discussion messages" retention policy setting. When it is off and "Do not prune discussion messages" is on, the prune keeps the message that starts each discussion, and its files. This applies to discussions that start after the update. When the prune deletes the file of a discussion's first message, quotes of that message in the discussion now show "File deleted".

- ([#43683](https://github.com/RocketChat/Rocket.Chat/pull/43683)) Fixes enabling a login service (OAuth, CAS, SAML or Apple) on a multi-instance deployment failing with a duplicate key error on some instances, which could leave SAML unconfigured on them

- ([#43732](https://github.com/RocketChat/Rocket.Chat/pull/43732)) Fixes the presence service crashing in microservices deployments when a user who belongs to many rooms connects or disconnects. Apps that listen to `IPostUserStatusChanged` again receive only the user's identity, roles and status fields, as before 8.6.0.

- ([#43339](https://github.com/RocketChat/Rocket.Chat/pull/43339)) Fixes the room image gallery showing images that were attached to the composer and removed without being sent

- <details><summary>Updated dependencies [9a6c98b451d84dd15d9cf7b628641b7bbb5924d1, 1cb836204af9f9e59b64db1dba9df53836e927a0, 46cba6391140d334aecbe764a0fc3341feb27ce9, 25a232e58bd49fa2cbad86f13a8e935c0a703170, fe0c8f942f64643988f6f0a089c4402fcdb5a55b, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/model-typings@3.1.0-rc.0
  - @rocket.chat/core-typings@9.1.0-rc.0
  - @rocket.chat/rest-typings@9.1.0-rc.0
  - @rocket.chat/tools@0.6.0-rc.0

  </details>

## 3.0.0

### Major Changes

- ([#40697](https://github.com/RocketChat/Rocket.Chat/pull/40697) by [@aleksandernsilva](https://github.com/aleksandernsilva)) Adds support for registering multiple phone numbers with labels per user. **Breaking:** the `phone` user field is replaced by the `phones` array (`{ number, label? }[]`); existing numbers are migrated automatically on upgrade.

- ([#41986](https://github.com/RocketChat/Rocket.Chat/pull/41986)) Removes the Atlassian Crowd integration. Atlassian has announced the end-of-life of Crowd, and workspaces that need directory-backed authentication can use the LDAP integration instead — Crowd itself exposes an LDAP interface. All `CROWD_*` settings, the Crowd login handler, the background user-sync job, and the Admin > Settings > Atlassian Crowd section are removed; on upgrade the settings and any scheduled sync job are deleted from the database. Users previously provisioned through Crowd keep their accounts, profile data, roles, and room memberships, but must sign in through another authentication method (such as LDAP or local password, using the "Forgot password" flow if needed).

- ([#41974](https://github.com/RocketChat/Rocket.Chat/pull/41974)) Removes unused indexes: `activity` on `rocketchat_livechat_visitor`, `ip_1_loginAt_-1` on `rocketchat_sessions`, `desktopNotifications`, `mobilePushNotifications` and `emailNotifications` on `rocketchat_subscription`, `roomId_1_userId_1_messageId_1` on `rocketchat_read_receipts` and `ts_1_reports.ts_1`, `message.u._id_1_ts_1`, `reportedUser._id_1_ts_1`, `message.rid_1_ts_1`, `message._id_1_ts_1` and `userId_1_ts_1` on `rocketchat_moderation_reports`.

- ([#42568](https://github.com/RocketChat/Rocket.Chat/pull/42568)) Renames the user `freeSwitchExtension` attribute to `sipExtension`, since the VoIP extension is no longer tied to FreeSWITCH and works with any SIP router. Existing users are migrated automatically on upgrade. REST API integrations must switch to the new name: the `users.create` and `users.update` parameters, the `users.info` query parameter, and the `sipExtension` field returned on user objects.

### Minor Changes

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Adds workspace-wide ABAC enforcement. Turning on **Enforce ABAC across all workspace rooms** locks every public channel and discussion, and every private channel and team that has no ABAC attributes or is missing one listed in **Attributes required in all ABAC rooms**. Nobody can post in a locked room or be added to one, and a callout in place of the composer explains why. Direct messages, Omnichannel conversations and federated rooms are never locked.

  While enforcement is on, new non-federated public channels, discussions, and private rooms without the required attributes cannot be created, and **Discussion > Enable** is switched off, then restored to its earlier value when enforcement ends. Removing the ABAC license turns enforcement off, and switching the attribute store clears the required attributes. `GET /v1/abac/attributes.listKeys` lists the keys available for the required attributes, and `GET /v1/rooms.info` returns `abacRequiredAttributes` while enforcement is on.

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Allows default and team default rooms to carry ABAC attributes. Assigning attributes to a default room, making an ABAC room a default and making an attributed team channel a team default no longer return `error-cannot-convert-default-room-to-abac`, `error-action-not-allowed` or `error-room-is-abac-managed`. With ABAC enabled, new users, team joins and new team defaults only add members to the attributed rooms they qualify for, and skip rooms locked by enforcement.

  `/invite-all-to` and `/invite-all-from` likewise add only the members an ABAC-managed room allows and name the ones they skipped, instead of failing on the first refusal. A locked target room, or one whose access cannot be decided, is refused and nobody is added.

- ([#42050](https://github.com/RocketChat/Rocket.Chat/pull/42050)) Adds admin control over user status (Enterprise only): from **Administration > Status and presence**, or while editing a user, an admin can turn someone's status off or hide it from chosen people, and a **Show status** setting turns status off for the whole workspace. A user whose status is turned off always appears offline and can no longer change it; a user who is only hidden from chosen people keeps control of their own status. The feature is off by default, behind the new **Manage user status** setting.

- ([#42501](https://github.com/RocketChat/Rocket.Chat/pull/42501)) Adds a native XMPP server (Enterprise, federation module) that federates directly with other XMPP servers over server-to-server connections. Rocket.Chat users can message any XMPP address, exchange presence with remote contacts, and join rooms on remote servers; remote XMPP users can join dedicated XMPP rooms hosted by Rocket.Chat. It runs as the `xmpp-server-service` microservice and is configured under **Administration → Settings → Federation → XMPP Server (Native)**.

- ([#42735](https://github.com/RocketChat/Rocket.Chat/pull/42735)) Limits two-factor authentication email codes to one for each user each minute. A password login that needs an email code now returns a `challengeId`, which clients can use to resend the code through `twoFactorChallenges.sendEmailCode`.

### Patch Changes

- ([#43277](https://github.com/RocketChat/Rocket.Chat/pull/43277)) Fixes high database load on busy workspaces with the Engagement Dashboard enabled, where every sent or deleted message read all of the day's dashboard records

- ([#41382](https://github.com/RocketChat/Rocket.Chat/pull/41382)) Indexes the push token string by storing each token as a flat `tokenValue`/`tokenType` pair, with VoIP tokens now kept in their own document instead of as an extra field on the device token. Changes the `POST /v1/push.token` response to return flat `tokenValue` and `tokenType` fields instead of the nested `token` object.

- ([#43469](https://github.com/RocketChat/Rocket.Chat/pull/43469)) Fixes instances started at the same time on a new database hanging at startup on a duplicate key error while creating the `GENERAL` room or the `rocket.cat` user

- ([#43271](https://github.com/RocketChat/Rocket.Chat/pull/43271)) Fixes high database load when many users disconnect at once, such as after a network outage or an instance restart

- ([#42410](https://github.com/RocketChat/Rocket.Chat/pull/42410)) Fixes the retention policy failing to prune rooms with a large backlog. Messages are now removed in batches and their trash copies written in bulk, a room that fails to prune no longer stops the rest of the run, the room's message counter is decremented by the right amount, read receipts of pruned messages are removed, and deleting a room with a very large history no longer fails

- ([#43278](https://github.com/RocketChat/Rocket.Chat/pull/43278)) Fixes instances started at the same time after an upgrade hanging at startup on a duplicate key error; they now start without a restart

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 12f0c0a9d48ded61bd12ba2e3dcee7b3d877e860, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 3dcddc61941c7896bc750220220cc7d5b72b9b46, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, 8b00fa367d7be9793c31bf578eb1b6c99bf240e9, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 4c152661022d34bfbe9bf78811eac286a31c47a5, cc5554d63e7341925dd7fd5844d77bd51834b572, 2559423eb2c897c5f1fe8c968c02380009a97df9, eaf5cedcce9f8e800415b4c49bce242f661462ea, 9a520fcd54321e154374182698c825aa09e87cc7, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, eb808dd70cfbd41a127d8655c62a21c4658fd2c0, bff76c34b21caddbc316d69b62fac858a73d7164, 61bdf0d5afb6714ea3cef087758f1d0eb3bfef45, 01204df7088b1362f14438d99c44bc4f6d6e840e, a39b03fe5c248079365162e31994e1dece63e7c2, 6c23db12912236374f41ae8f43ca7409b7b8b56c, 5feb08c8d83883c4142fda5d98cd1e1435d5d3b8]:</summary>
  - @rocket.chat/core-typings@9.0.0
  - @rocket.chat/rest-typings@9.0.0
  - @rocket.chat/model-typings@3.0.0
  - @rocket.chat/tools@0.5.0

  </details>

## 3.0.0-rc.1

### Patch Changes

- ([#43277](https://github.com/RocketChat/Rocket.Chat/pull/43277)) Fixes high database load on busy workspaces with the Engagement Dashboard enabled, where every sent or deleted message read all of the day's dashboard records

- ([#43469](https://github.com/RocketChat/Rocket.Chat/pull/43469)) Fixes instances started at the same time on a new database hanging at startup on a duplicate key error while creating the `GENERAL` room or the `rocket.cat` user

- ([#43271](https://github.com/RocketChat/Rocket.Chat/pull/43271)) Fixes high database load when many users disconnect at once, such as after a network outage or an instance restart

- ([#43278](https://github.com/RocketChat/Rocket.Chat/pull/43278)) Fixes instances started at the same time after an upgrade hanging at startup on a duplicate key error; they now start without a restart

- <details><summary>Updated dependencies [3dcddc61941c7896bc750220220cc7d5b72b9b46, 4c152661022d34bfbe9bf78811eac286a31c47a5, bff76c34b21caddbc316d69b62fac858a73d7164]:</summary>
  - @rocket.chat/model-typings@3.0.0-rc.1
  - @rocket.chat/core-typings@9.0.0-rc.4
  - @rocket.chat/rest-typings@9.0.0-rc.4

  </details>

## 3.0.0-rc.0

### Major Changes

- ([#40697](https://github.com/RocketChat/Rocket.Chat/pull/40697) by [@aleksandernsilva](https://github.com/aleksandernsilva)) Adds support for registering multiple phone numbers with labels per user. **Breaking:** the `phone` user field is replaced by the `phones` array (`{ number, label? }[]`); existing numbers are migrated automatically on upgrade.

- ([#41986](https://github.com/RocketChat/Rocket.Chat/pull/41986)) Removes the Atlassian Crowd integration. Atlassian has announced the end-of-life of Crowd, and workspaces that need directory-backed authentication can use the LDAP integration instead — Crowd itself exposes an LDAP interface. All `CROWD_*` settings, the Crowd login handler, the background user-sync job, and the Admin > Settings > Atlassian Crowd section are removed; on upgrade the settings and any scheduled sync job are deleted from the database. Users previously provisioned through Crowd keep their accounts, profile data, roles, and room memberships, but must sign in through another authentication method (such as LDAP or local password, using the "Forgot password" flow if needed).

- ([#41974](https://github.com/RocketChat/Rocket.Chat/pull/41974)) Removes unused indexes: `activity` on `rocketchat_livechat_visitor`, `ip_1_loginAt_-1` on `rocketchat_sessions`, `desktopNotifications`, `mobilePushNotifications` and `emailNotifications` on `rocketchat_subscription`, `roomId_1_userId_1_messageId_1` on `rocketchat_read_receipts` and `ts_1_reports.ts_1`, `message.u._id_1_ts_1`, `reportedUser._id_1_ts_1`, `message.rid_1_ts_1`, `message._id_1_ts_1` and `userId_1_ts_1` on `rocketchat_moderation_reports`.

- ([#42568](https://github.com/RocketChat/Rocket.Chat/pull/42568)) Renames the user `freeSwitchExtension` attribute to `sipExtension`, since the VoIP extension is no longer tied to FreeSWITCH and works with any SIP router. Existing users are migrated automatically on upgrade. REST API integrations must switch to the new name: the `users.create` and `users.update` parameters, the `users.info` query parameter, and the `sipExtension` field returned on user objects.

### Minor Changes

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Adds workspace-wide ABAC enforcement. Turning on **Enforce ABAC across all workspace rooms** locks every public channel and discussion, and every private channel and team that has no ABAC attributes or is missing one listed in **Attributes required in all ABAC rooms**. Nobody can post in a locked room or be added to one, and a callout in place of the composer explains why. Direct messages, Omnichannel conversations and federated rooms are never locked.

  While enforcement is on, new non-federated public channels, discussions, and private rooms without the required attributes cannot be created, and **Discussion > Enable** is switched off, then restored to its earlier value when enforcement ends. Removing the ABAC license turns enforcement off, and switching the attribute store clears the required attributes. `GET /v1/abac/attributes.listKeys` lists the keys available for the required attributes, and `GET /v1/rooms.info` returns `abacRequiredAttributes` while enforcement is on.

- ([#42850](https://github.com/RocketChat/Rocket.Chat/pull/42850)) Allows default and team default rooms to carry ABAC attributes. Assigning attributes to a default room, making an ABAC room a default and making an attributed team channel a team default no longer return `error-cannot-convert-default-room-to-abac`, `error-action-not-allowed` or `error-room-is-abac-managed`. With ABAC enabled, new users, team joins and new team defaults only add members to the attributed rooms they qualify for, and skip rooms locked by enforcement.

  `/invite-all-to` and `/invite-all-from` likewise add only the members an ABAC-managed room allows and name the ones they skipped, instead of failing on the first refusal. A locked target room, or one whose access cannot be decided, is refused and nobody is added.

- ([#42050](https://github.com/RocketChat/Rocket.Chat/pull/42050)) Adds admin control over user status (Enterprise only): from **Administration > Status and presence**, or while editing a user, an admin can turn someone's status off or hide it from chosen people, and a **Show status** setting turns status off for the whole workspace. A user whose status is turned off always appears offline and can no longer change it; a user who is only hidden from chosen people keeps control of their own status. The feature is off by default, behind the new **Manage user status** setting.

- ([#42501](https://github.com/RocketChat/Rocket.Chat/pull/42501)) Adds a native XMPP server (Enterprise, federation module) that federates directly with other XMPP servers over server-to-server connections. Rocket.Chat users can message any XMPP address, exchange presence with remote contacts, and join rooms on remote servers; remote XMPP users can join dedicated XMPP rooms hosted by Rocket.Chat. It runs as the `xmpp-server-service` microservice and is configured under **Administration → Settings → Federation → XMPP Server (Native)**.

- ([#42735](https://github.com/RocketChat/Rocket.Chat/pull/42735)) Limits two-factor authentication email codes to one for each user each minute. A password login that needs an email code now returns a `challengeId`, which clients can use to resend the code through `twoFactorChallenges.sendEmailCode`.

### Patch Changes

- ([#41382](https://github.com/RocketChat/Rocket.Chat/pull/41382)) Indexes the push token string by storing each token as a flat `tokenValue`/`tokenType` pair, with VoIP tokens now kept in their own document instead of as an extra field on the device token. Changes the `POST /v1/push.token` response to return flat `tokenValue` and `tokenType` fields instead of the nested `token` object.

- ([#42410](https://github.com/RocketChat/Rocket.Chat/pull/42410)) Fixes the retention policy failing to prune rooms with a large backlog. Messages are now removed in batches and their trash copies written in bulk, a room that fails to prune no longer stops the rest of the run, the room's message counter is decremented by the right amount, read receipts of pruned messages are removed, and deleting a room with a very large history no longer fails

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 12f0c0a9d48ded61bd12ba2e3dcee7b3d877e860, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, cc5554d63e7341925dd7fd5844d77bd51834b572, 2559423eb2c897c5f1fe8c968c02380009a97df9, eaf5cedcce9f8e800415b4c49bce242f661462ea, 9a520fcd54321e154374182698c825aa09e87cc7, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, eb808dd70cfbd41a127d8655c62a21c4658fd2c0, 61bdf0d5afb6714ea3cef087758f1d0eb3bfef45, 01204df7088b1362f14438d99c44bc4f6d6e840e, a39b03fe5c248079365162e31994e1dece63e7c2, 6c23db12912236374f41ae8f43ca7409b7b8b56c, 5feb08c8d83883c4142fda5d98cd1e1435d5d3b8]:</summary>
  - @rocket.chat/core-typings@9.0.0-rc.0
  - @rocket.chat/rest-typings@9.0.0-rc.0
  - @rocket.chat/model-typings@3.0.0-rc.0
  - @rocket.chat/tools@0.5.0-rc.0
  - @rocket.chat/random@1.2.4
  - @rocket.chat/sha256@1.0.13

  </details>

## 2.6.1

### Patch Changes

- ([#43277](https://github.com/RocketChat/Rocket.Chat/pull/43277)) Fixes high database load on busy workspaces with the Engagement Dashboard enabled, where every sent or deleted message read all of the day's dashboard records

- ([#43469](https://github.com/RocketChat/Rocket.Chat/pull/43469)) Fixes instances started at the same time on a new database hanging at startup on a duplicate key error while creating the `GENERAL` room or the `rocket.cat` user

- ([#43271](https://github.com/RocketChat/Rocket.Chat/pull/43271)) Fixes high database load when many users disconnect at once, such as after a network outage or an instance restart

- ([#43278](https://github.com/RocketChat/Rocket.Chat/pull/43278)) Fixes instances started at the same time after an upgrade hanging at startup on a duplicate key error; they now start without a restart

- <details><summary>Updated dependencies [968b1ee6c3779961d49c9a0a440262ab3966029f, 9d1afa454d964374e9cd6e10433b83ae16dc90ef, f871858c7dd52cd6849032425dce3a4670e14285]:</summary>
  - @rocket.chat/model-typings@2.6.1
  - @rocket.chat/core-typings@8.9.1
  - @rocket.chat/rest-typings@8.9.1

  </details>

## 2.6.0

### Minor Changes

- ([#40484](https://github.com/RocketChat/Rocket.Chat/pull/40484) by [@aleksandernsilva](https://github.com/aleksandernsilva)) Adds name and avatar resolution for external voice calls

- ([#40500](https://github.com/RocketChat/Rocket.Chat/pull/40500)) Started storing SIP Call Id on the media calls model
  Added an endpoint to retrieve media calls data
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

- ([#42016](https://github.com/RocketChat/Rocket.Chat/pull/42016)) Fixes the admin and search directory omitting local users whose documents still carried data from the removed legacy federation, making them unsearchable in Directory > Users while still visible in Spotlight and Administration > Users.

- ([#42029](https://github.com/RocketChat/Rocket.Chat/pull/42029)) Improves the performance of sending and deleting messages in discussions by updating the discussion's message counter incrementally instead of recounting hidden system messages on every message

- ([#42018](https://github.com/RocketChat/Rocket.Chat/pull/42018)) Fixes Omnichannel rooms failing to register agent responses (and showing send errors on messages and file uploads that were actually delivered) when the room carried corrupted visitor activity data created by older app integrations

- ([#42099](https://github.com/RocketChat/Rocket.Chat/pull/42099)) Fixes two factor authentication for SAML authentication method.

- <details><summary>Updated dependencies [75e5b937aab6f6884df522af9e4aee2b6463fdfd, e7fd972c86b04b8cf80e7be8ec825f176939203b, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 38ea6ba80fd0e8d7c41a44278d54703b5d70da56, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 71cb69992cf9f6a85fff7278dbf5481b64b5c735, 7d7a5c403e175df889afe303c34b9154c4ad6d70, 2f18297792c973da326be7253f497d239ea6f2b0, 4be043d9356fd50d2e3e1b585008368f90e95505, 781a3bccc16378284afabae87abf11897c6e1013, b263243745917337314259cf987c0e989cf0cdc9, 4be043d9356fd50d2e3e1b585008368f90e95505, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 6b7ce0cc0f32cda7a78b91effaff5fc02aab4340, 37faaa89ad1b4b721d6054e40a91327bd8140525, 4964afe2dd4301ae02ba0299231fc946920837b9]:</summary>
  - @rocket.chat/model-typings@2.6.0
  - @rocket.chat/core-typings@8.9.0
  - @rocket.chat/rest-typings@8.9.0
  - @rocket.chat/random@1.2.4

  </details>

## 2.6.0-rc.0

### Minor Changes

- ([#40484](https://github.com/RocketChat/Rocket.Chat/pull/40484) by [@aleksandernsilva](https://github.com/aleksandernsilva)) Adds name and avatar resolution for external voice calls

- ([#40500](https://github.com/RocketChat/Rocket.Chat/pull/40500)) Started storing SIP Call Id on the media calls model
  Added an endpoint to retrieve media calls data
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

- ([#42016](https://github.com/RocketChat/Rocket.Chat/pull/42016)) Fixes the admin and search directory omitting local users whose documents still carried data from the removed legacy federation, making them unsearchable in Directory > Users while still visible in Spotlight and Administration > Users.

- ([#42029](https://github.com/RocketChat/Rocket.Chat/pull/42029)) Improves the performance of sending and deleting messages in discussions by updating the discussion's message counter incrementally instead of recounting hidden system messages on every message

- ([#42018](https://github.com/RocketChat/Rocket.Chat/pull/42018)) Fixes Omnichannel rooms failing to register agent responses (and showing send errors on messages and file uploads that were actually delivered) when the room carried corrupted visitor activity data created by older app integrations

- ([#42099](https://github.com/RocketChat/Rocket.Chat/pull/42099)) Fixes two factor authentication for SAML authentication method.

- <details><summary>Updated dependencies [75e5b937aab6f6884df522af9e4aee2b6463fdfd, e7fd972c86b04b8cf80e7be8ec825f176939203b, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 38ea6ba80fd0e8d7c41a44278d54703b5d70da56, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 71cb69992cf9f6a85fff7278dbf5481b64b5c735, 7d7a5c403e175df889afe303c34b9154c4ad6d70, 2f18297792c973da326be7253f497d239ea6f2b0, 4be043d9356fd50d2e3e1b585008368f90e95505, 781a3bccc16378284afabae87abf11897c6e1013, b263243745917337314259cf987c0e989cf0cdc9, 4be043d9356fd50d2e3e1b585008368f90e95505, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 6b7ce0cc0f32cda7a78b91effaff5fc02aab4340, 37faaa89ad1b4b721d6054e40a91327bd8140525, 4964afe2dd4301ae02ba0299231fc946920837b9]:</summary>
  - @rocket.chat/model-typings@2.6.0-rc.0
  - @rocket.chat/core-typings@8.9.0-rc.0
  - @rocket.chat/rest-typings@8.9.0-rc.0
  - @rocket.chat/random@1.2.4-rc.0

  </details>

## 2.5.1

### Patch Changes

- ([#42042](https://github.com/RocketChat/Rocket.Chat/pull/42042) by [@dionisio-bot](https://github.com/dionisio-bot)) Fixes Omnichannel rooms failing to register agent responses (and showing send errors on messages and file uploads that were actually delivered) when the room carried corrupted visitor activity data created by older app integrations

- <details><summary>Updated dependencies [61e940939adce0e512bdba3bbb33d27aec2a1fea]:</summary>
  - @rocket.chat/model-typings@2.5.1
  - @rocket.chat/core-typings@8.8.1
  - @rocket.chat/rest-typings@8.8.1

  </details>

## 2.5.0

### Minor Changes

- ([#41355](https://github.com/RocketChat/Rocket.Chat/pull/41355)) Replaces the "Drafts in sidebar" feature preview with an always-on draft indicator. Thread-composer drafts are also persisted per thread and indicated in the thread list

- ([#41747](https://github.com/RocketChat/Rocket.Chat/pull/41747)) Adds status visibility, letting users hide their presence and status message from specific people they choose. Blocked people see that user as offline, indistinguishable from genuinely offline, and the block can be lifted at any time — changes apply live, without a reload.

### Patch Changes

- ([#41755](https://github.com/RocketChat/Rocket.Chat/pull/41755)) Fixes `POST /v1/banners.dismiss` failing with `Banner not found` for banners stored in the user's record (such as the version update ones), which were never marked as read. The endpoint now marks them as read as the deprecated `banner/dismiss` method did, and only fails when the banner does not exist in the banners collection nor in the user's record.

- ([#41673](https://github.com/RocketChat/Rocket.Chat/pull/41673)) Fixes the messages count displayed on a discussion taking into account system messages which are hidden inside of it, making the count higher than the number of messages actually visible after opening the discussion. The count now excludes every system message type hidden either globally or on the discussion itself. A hint was also added to the `Hide system messages` option of the room edit panel clarifying that the hidden messages are not included in the count.

- ([#41702](https://github.com/RocketChat/Rocket.Chat/pull/41702)) Fixes discussion parent message count and last-message timestamp out of sync with the discussion

- ([#41763](https://github.com/RocketChat/Rocket.Chat/pull/41763)) Drops `@rocket.chat/string-helpers` in favor of `@rocket.chat/tools`

- <details><summary>Updated dependencies [097884fb750bb68396a299230e2f20219dfe0e5a, 4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, 18f5eb45d098ca64d403fdae4704211000efba29, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 6dc66fbe33b7dae6e386e51dadb56b0a70994e80, 20528861308cee6561444fd970c9a080013a7ecf, 8984df841e1ecc46198e073982adabc1f069c352, 7f9592dc92567993f41d0e3510ecc9c00637a4cc, a9f3e6cd3f31eac17bec626287fcf815d802e9b9, 742009a09148e33d141f50691cdec0f7e9818535]:</summary>
  - @rocket.chat/rest-typings@8.8.0
  - @rocket.chat/model-typings@2.5.0
  - @rocket.chat/core-typings@8.8.0
  - @rocket.chat/tools@0.4.0

  </details>

## 2.5.0-rc.0

### Minor Changes

- ([#41355](https://github.com/RocketChat/Rocket.Chat/pull/41355)) Replaces the "Drafts in sidebar" feature preview with an always-on draft indicator. Thread-composer drafts are also persisted per thread and indicated in the thread list

- ([#41747](https://github.com/RocketChat/Rocket.Chat/pull/41747)) Adds status visibility, letting users hide their presence and status message from specific people they choose. Blocked people see that user as offline, indistinguishable from genuinely offline, and the block can be lifted at any time — changes apply live, without a reload.

### Patch Changes

- ([#41755](https://github.com/RocketChat/Rocket.Chat/pull/41755)) Fixes `POST /v1/banners.dismiss` failing with `Banner not found` for banners stored in the user's record (such as the version update ones), which were never marked as read. The endpoint now marks them as read as the deprecated `banner/dismiss` method did, and only fails when the banner does not exist in the banners collection nor in the user's record.

- ([#41673](https://github.com/RocketChat/Rocket.Chat/pull/41673)) Fixes the messages count displayed on a discussion taking into account system messages which are hidden inside of it, making the count higher than the number of messages actually visible after opening the discussion. The count now excludes every system message type hidden either globally or on the discussion itself. A hint was also added to the `Hide system messages` option of the room edit panel clarifying that the hidden messages are not included in the count.

- ([#41702](https://github.com/RocketChat/Rocket.Chat/pull/41702)) Fixes discussion parent message count and last-message timestamp out of sync with the discussion

- ([#41763](https://github.com/RocketChat/Rocket.Chat/pull/41763)) Drops `@rocket.chat/string-helpers` in favor of `@rocket.chat/tools`

- <details><summary>Updated dependencies [097884fb750bb68396a299230e2f20219dfe0e5a, 4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, 18f5eb45d098ca64d403fdae4704211000efba29, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 6dc66fbe33b7dae6e386e51dadb56b0a70994e80, 20528861308cee6561444fd970c9a080013a7ecf, 8984df841e1ecc46198e073982adabc1f069c352, 7f9592dc92567993f41d0e3510ecc9c00637a4cc, a9f3e6cd3f31eac17bec626287fcf815d802e9b9, 742009a09148e33d141f50691cdec0f7e9818535]:</summary>
  - @rocket.chat/rest-typings@8.8.0-rc.0
  - @rocket.chat/model-typings@2.5.0-rc.0
  - @rocket.chat/core-typings@8.8.0-rc.0
  - @rocket.chat/tools@0.4.0-rc.0
  - @rocket.chat/random@1.2.3
  - @rocket.chat/sha256@1.0.13

  </details>

## 2.4.0

### Minor Changes

- ([#40351](https://github.com/RocketChat/Rocket.Chat/pull/40351)) Adds `current` field to `DeviceManagementSession` type and `currentLoginToken` parameter to `aggregateSessionsByUserId`, allowing the sessions endpoint to identify and flag the caller's active session.

- ([#40721](https://github.com/RocketChat/Rocket.Chat/pull/40721)) ## Phishing-Resistant Multi-Factor Authentication

  Introduces a more secure and reliable server-side OAuth authentication flow.

  ### What’s New
  - **Improved OAuth login security**
    OAuth authentication now happens fully on the server, reducing the risk of token theft, phishing attacks, and client-side credential interception.
  - **Built-in CSRF, state validation, and PKCE protection**
    OAuth logins now include stronger protection against CSRF attacks, request tampering, and authorization code interception through secure state validation and PKCE support.
  - **Improved two-step verification with OAuth logins**
    Users with email or TOTP two-factor authentication enabled will now be asked to complete 2FA even when signing in with providers like Google, GitHub, GitLab, and others.
  - **Improved mobile & desktop app login**
    Mobile and desktop apps now support a smoother and more secure deep-link OAuth login flow.
  - **A new setting to enable/disable new OAuth Flow**
    Enable this new setting `Accounts_OAuth_Use_Modern_Flow` to use all of the above mentioned features.

### Patch Changes

- ([#41174](https://github.com/RocketChat/Rocket.Chat/pull/41174)) Fixes race conditions in several check-then-write database flows by collapsing them into single atomic operations: CAS login tokens can no longer be consumed by two concurrent logins, revoking a room invite no longer emits duplicate removal notifications, and deleting an integration now enforces the creator-only permission scope in the delete itself

- ([#41285](https://github.com/RocketChat/Rocket.Chat/pull/41285)) Fixes the Slack importer storing shared files as raw URLs in the message body. Imported file messages now stay hidden until "Download Pending Files" button fetches them, then display as native attachments with image previews. Failed downloads (e.g. invalidated export links) are no longer silently saved as the file's content — they are counted as errors and can be retried.

- ([#41169](https://github.com/RocketChat/Rocket.Chat/pull/41169)) Fixes a race condition that left messages permanently undecryptable ("incorrect encryption key") in rooms created with encryption enabled. When several members opened such a room at the same time, each client could independently generate and distribute a different group key. Establishing the room key is now atomic (first-write-wins) on the server, and a client that loses the race discards its locally generated key and adopts the established one instead of encrypting with a divergent key.

- ([#41069](https://github.com/RocketChat/Rocket.Chat/pull/41069)) Security Hotfix (https://docs.rocket.chat/docs/security-fixes-and-updates)

- ([#41279](https://github.com/RocketChat/Rocket.Chat/pull/41279)) Fixes LDAP sync failing to merge an existing user matched by email, which caused a `Username already exists` error when the user's username differed from the directory.

- ([#41101](https://github.com/RocketChat/Rocket.Chat/pull/41101)) Improved `/v1/spotlight` search performance: results return faster, and room searches now read from secondary database replicas when available, reducing load on the primary.

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 4b57346a59b5c9433c25845c886be11af1bf71d4, 8d8cd01d0a4e6872ed543320c966efd52140e884, ffe1b646226eeeda5a4d4697c831e568ec1eec64, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, b2b5edf5b37be3ee070290553f6aec42c39c98f6, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17, 6041285601ce6f9586f85cff72fb167642893245]:</summary>
  - @rocket.chat/model-typings@2.4.0
  - @rocket.chat/core-typings@8.7.0
  - @rocket.chat/rest-typings@8.7.0

  </details>

## 2.4.0-rc.0

### Minor Changes

- ([#40351](https://github.com/RocketChat/Rocket.Chat/pull/40351)) Adds `current` field to `DeviceManagementSession` type and `currentLoginToken` parameter to `aggregateSessionsByUserId`, allowing the sessions endpoint to identify and flag the caller's active session.

- ([#40721](https://github.com/RocketChat/Rocket.Chat/pull/40721)) ## Phishing-Resistant Multi-Factor Authentication

  Introduces a more secure and reliable server-side OAuth authentication flow.

  ### What’s New
  - **Improved OAuth login security**
    OAuth authentication now happens fully on the server, reducing the risk of token theft, phishing attacks, and client-side credential interception.
  - **Built-in CSRF, state validation, and PKCE protection**
    OAuth logins now include stronger protection against CSRF attacks, request tampering, and authorization code interception through secure state validation and PKCE support.
  - **Improved two-step verification with OAuth logins**
    Users with email or TOTP two-factor authentication enabled will now be asked to complete 2FA even when signing in with providers like Google, GitHub, GitLab, and others.
  - **Improved mobile & desktop app login**
    Mobile and desktop apps now support a smoother and more secure deep-link OAuth login flow.
  - **A new setting to enable/disable new OAuth Flow**
    Enable this new setting `Accounts_OAuth_Use_Modern_Flow` to use all of the above mentioned features.

### Patch Changes

- ([#41174](https://github.com/RocketChat/Rocket.Chat/pull/41174)) Fixes race conditions in several check-then-write database flows by collapsing them into single atomic operations: CAS login tokens can no longer be consumed by two concurrent logins, revoking a room invite no longer emits duplicate removal notifications, and deleting an integration now enforces the creator-only permission scope in the delete itself

- ([#41285](https://github.com/RocketChat/Rocket.Chat/pull/41285)) Fixes the Slack importer storing shared files as raw URLs in the message body. Imported file messages now stay hidden until "Download Pending Files" button fetches them, then display as native attachments with image previews. Failed downloads (e.g. invalidated export links) are no longer silently saved as the file's content — they are counted as errors and can be retried.

- ([#41169](https://github.com/RocketChat/Rocket.Chat/pull/41169)) Fixes a race condition that left messages permanently undecryptable ("incorrect encryption key") in rooms created with encryption enabled. When several members opened such a room at the same time, each client could independently generate and distribute a different group key. Establishing the room key is now atomic (first-write-wins) on the server, and a client that loses the race discards its locally generated key and adopts the established one instead of encrypting with a divergent key.

- ([#41069](https://github.com/RocketChat/Rocket.Chat/pull/41069)) Security Hotfix (https://docs.rocket.chat/docs/security-fixes-and-updates)

- ([#41279](https://github.com/RocketChat/Rocket.Chat/pull/41279)) Fixes LDAP sync failing to merge an existing user matched by email, which caused a `Username already exists` error when the user's username differed from the directory.

- ([#41101](https://github.com/RocketChat/Rocket.Chat/pull/41101)) Improved `/v1/spotlight` search performance: results return faster, and room searches now read from secondary database replicas when available, reducing load on the primary.

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 4b57346a59b5c9433c25845c886be11af1bf71d4, 8d8cd01d0a4e6872ed543320c966efd52140e884, ffe1b646226eeeda5a4d4697c831e568ec1eec64, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, b2b5edf5b37be3ee070290553f6aec42c39c98f6, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 73c3aec49bacdfb42e67b6cbf90dfffbb65e0658, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17, 6041285601ce6f9586f85cff72fb167642893245]:</summary>
  - @rocket.chat/model-typings@2.4.0-rc.0
  - @rocket.chat/core-typings@8.7.0-rc.0
  - @rocket.chat/rest-typings@8.7.0-rc.0

## 2.3.2

### Patch Changes

- ([#41243](https://github.com/RocketChat/Rocket.Chat/pull/41243) by [@dionisio-bot](https://github.com/dionisio-bot)) Security Hotfix (https://docs.rocket.chat/docs/security-fixes-and-updates)

- <details><summary>Updated dependencies [89ab75ca9121feb289a0f5744a526361364b8867]:</summary>
  - @rocket.chat/core-typings@8.6.1
  - @rocket.chat/model-typings@2.3.2
  - @rocket.chat/rest-typings@8.6.1

  </details>

## 2.3.1

### Patch Changes

- ([#40992](https://github.com/RocketChat/Rocket.Chat/pull/40992)) Fixes auto-translate not activating for users who set their language preference after joining rooms

- ([#40274](https://github.com/RocketChat/Rocket.Chat/pull/40274)) Adds the backend foundation for a unified presence engine with a priority-based claim system (internal > manual > external), status expiration, and previous state restore.

- <details><summary>Updated dependencies [73e12e1707baea845395e0582892f65456598672, 7380c44c751eff9ee624d80bf26370411ffed78b, f4f361234f00bd44efe348df4355e9d3cf80efe0, 9a36221f1fbf5ca417325204637c9f32fe760443, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, 9a36221f1fbf5ca417325204637c9f32fe760443, 9a36221f1fbf5ca417325204637c9f32fe760443, fa685d0ddfdf1167705a58b5d846a993144e3734, 6bd9182ae1d914a55e70866db43e8d2038f7be28, 6fa5378a940cbc809800b3c7d7c0639810bb0ab8, f63b965f82b0ddc590c633706f7c31c8c5251b53]:</summary>
  - @rocket.chat/model-typings@2.3.1
  - @rocket.chat/core-typings@8.6.0
  - @rocket.chat/rest-typings@8.6.0

  </details>

## 2.3.1-rc.0

### Patch Changes

- ([#40992](https://github.com/RocketChat/Rocket.Chat/pull/40992)) Fixes auto-translate not activating for users who set their language preference after joining rooms

- ([#40274](https://github.com/RocketChat/Rocket.Chat/pull/40274)) Adds the backend foundation for a unified presence engine with a priority-based claim system (internal > manual > external), status expiration, and previous state restore.

- <details><summary>Updated dependencies [73e12e1707baea845395e0582892f65456598672, 7380c44c751eff9ee624d80bf26370411ffed78b, f4f361234f00bd44efe348df4355e9d3cf80efe0, 9a36221f1fbf5ca417325204637c9f32fe760443, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, f57901d91feaccedd00dee65b78775b20235825b, 9a36221f1fbf5ca417325204637c9f32fe760443, 9a36221f1fbf5ca417325204637c9f32fe760443, fa685d0ddfdf1167705a58b5d846a993144e3734, 6bd9182ae1d914a55e70866db43e8d2038f7be28, f63b965f82b0ddc590c633706f7c31c8c5251b53]:</summary>
  - @rocket.chat/model-typings@2.3.1-rc.0
  - @rocket.chat/core-typings@8.6.0-rc.0
  - @rocket.chat/rest-typings@8.6.0-rc.0

  </details>

## 2.3.0

### Minor Changes

- ([#39617](https://github.com/RocketChat/Rocket.Chat/pull/39617)) Adds new API endpoints `custom-sounds.create` and `custom-sounds.update` to manage custom sounds with strict file validation for size and specific MIME types to ensure system compatibility.

- ([#40397](https://github.com/RocketChat/Rocket.Chat/pull/40397)) Adds the `USE_ROOM_SEARCH_INDEX` environment variable. When set to `true`, the messages collection's text index is created as `{ rid: 1, msg: 'text' }` instead of the default `{ msg: 'text' }`. The compound shape lets per-room `$text` searches use `rid` as a prefix, dramatically reducing the portion of the index scanned on workspaces where global search is disabled.

  The index is reconciled on every startup: if the existing text index already matches the desired shape, nothing happens; otherwise the stale text index is dropped and the desired one is recreated. Unsetting the variable on a later boot reverts to the default shape.

### Patch Changes

- ([#40524](https://github.com/RocketChat/Rocket.Chat/pull/40524)) Ensures OAuth tokens are cleaned up after user deactivation

- ([#40496](https://github.com/RocketChat/Rocket.Chat/pull/40496)) Ensures that deactivated users have their login tokens cleaned up in users.deactivateidle

- ([#40405](https://github.com/RocketChat/Rocket.Chat/pull/40405)) Security Hotfix (https://docs.rocket.chat/docs/security-fixes-and-updates)

- <details><summary>Updated dependencies [f7d47dd3517ec14ca2ec5c3c95fcdf9e1e2fb8b0, 4c3984593017d59edd631bf8ae4f35f9d3c3db36, b6b04aadfcc8558f888b334e37c46a77e5816237, 4704bf81ca370f120af32185a7c55407a26f8514, 12897e25d0dc25b7373f5264d38f38a5a7444257, b1c2668b74bfb49ebaefe2f581b2f8be5d4d1dd6]:</summary>
  - @rocket.chat/model-typings@2.3.0
  - @rocket.chat/rest-typings@8.5.0
  - @rocket.chat/core-typings@8.5.0

  </details>

## 2.3.0-rc.0

### Minor Changes

- ([#39760](https://github.com/RocketChat/Rocket.Chat/pull/39760)) ## Phishing-Resistant Multi-Factor Authentication

  Introduces a more secure and reliable server-side OAuth authentication flow.

  ### What’s New
  - **Improved OAuth login security**
    OAuth authentication now happens fully on the server, reducing the risk of token theft, phishing attacks, and client-side credential interception.
  - **Built-in CSRF, state validation, and PKCE protection**
    OAuth logins now include stronger protection against CSRF attacks, request tampering, and authorization code interception through secure state validation and PKCE support.
  - **Improved two-step verification with OAuth logins**
    Users with email or TOTP two-factor authentication enabled will now be asked to complete 2FA even when signing in with providers like Google, GitHub, GitLab, and others.
  - **Improved mobile & desktop app login**
    Mobile and desktop apps now support a smoother and more secure deep-link OAuth login flow.

- ([#39617](https://github.com/RocketChat/Rocket.Chat/pull/39617)) Adds new API endpoints `custom-sounds.create` and `custom-sounds.update` to manage custom sounds with strict file validation for size and specific MIME types to ensure system compatibility.

- ([#40397](https://github.com/RocketChat/Rocket.Chat/pull/40397)) Adds the `USE_ROOM_SEARCH_INDEX` environment variable. When set to `true`, the messages collection's text index is created as `{ rid: 1, msg: 'text' }` instead of the default `{ msg: 'text' }`. The compound shape lets per-room `$text` searches use `rid` as a prefix, dramatically reducing the portion of the index scanned on workspaces where global search is disabled.

  The index is reconciled on every startup: if the existing text index already matches the desired shape, nothing happens; otherwise the stale text index is dropped and the desired one is recreated. Unsetting the variable on a later boot reverts to the default shape.

### Patch Changes

- ([#40524](https://github.com/RocketChat/Rocket.Chat/pull/40524)) Ensures OAuth tokens are cleaned up after user deactivation

- ([#40496](https://github.com/RocketChat/Rocket.Chat/pull/40496)) Ensures that deactivated users have their login tokens cleaned up in users.deactivateidle

- ([#40405](https://github.com/RocketChat/Rocket.Chat/pull/40405)) Security Hotfix (https://docs.rocket.chat/docs/security-fixes-and-updates)

- <details><summary>Updated dependencies [f7d47dd3517ec14ca2ec5c3c95fcdf9e1e2fb8b0, 4c3984593017d59edd631bf8ae4f35f9d3c3db36, ae9f740d6af20557eac61b4af902c868b4132b49, b6b04aadfcc8558f888b334e37c46a77e5816237, 4704bf81ca370f120af32185a7c55407a26f8514, 12897e25d0dc25b7373f5264d38f38a5a7444257, b1c2668b74bfb49ebaefe2f581b2f8be5d4d1dd6]:</summary>
  - @rocket.chat/model-typings@2.3.0-rc.0
  - @rocket.chat/rest-typings@8.5.0-rc.0
  - @rocket.chat/core-typings@8.5.0-rc.0

## 2.2.2

### Patch Changes

- ([#40627](https://github.com/RocketChat/Rocket.Chat/pull/40627) by [@dionisio-bot](https://github.com/dionisio-bot)) Ensures OAuth tokens are cleaned up after user deactivation

- ([#40559](https://github.com/RocketChat/Rocket.Chat/pull/40559) by [@dionisio-bot](https://github.com/dionisio-bot)) Ensures that deactivated users have their login tokens cleaned up in users.deactivateidle

- <details><summary>Updated dependencies [b0c593db9bc0bbbb603e673ddcdc48aad4f4e721, f422eb613d8cae43dc1e44d71b6ecb5a0a9c5d92, 3a3f0e1103bd0b8aaf93c16300ed664aed7a67a1]:</summary>
  - @rocket.chat/model-typings@2.2.2
  - @rocket.chat/rest-typings@8.4.2
  - @rocket.chat/core-typings@8.4.2
    </details>

  </details>

## 2.2.1

### Patch Changes

- ([#40410](https://github.com/RocketChat/Rocket.Chat/pull/40410) by [@dionisio-bot](https://github.com/dionisio-bot)) Security Hotfix (https://docs.rocket.chat/docs/security-fixes-and-updates)

- <details><summary>Updated dependencies [5b291c38600757482aaf261a02487abdf5f14007]:</summary>
  - @rocket.chat/model-typings@2.2.1
  - @rocket.chat/core-typings@8.4.1
  - @rocket.chat/rest-typings@8.4.1

  </details>

## 2.2.0

### Minor Changes

- ([#40141](https://github.com/RocketChat/Rocket.Chat/pull/40141)) Adds a new REST endpoint to accept or reject media calls without an active media session

- ([#39535](https://github.com/RocketChat/Rocket.Chat/pull/39535)) Adds externalIds field to livechat visitors for external platform identification.

- ([#39495](https://github.com/RocketChat/Rocket.Chat/pull/39495)) Updates omnichannel routing so agents with `offline` status are always excluded from assignment. The `Livechat_enabled_when_agent_idle` setting now only affects agents with `away` status.

### Patch Changes

- ([#39246](https://github.com/RocketChat/Rocket.Chat/pull/39246)) Fixes an issue where messages appeared as unread even when all active users had read them. Read receipts now correctly ignore deactivated users.

- ([#39905](https://github.com/RocketChat/Rocket.Chat/pull/39905)) Fixes array resorting when appending visitor emails/phones to ensure chat transcripts are sent to the correct registration email.

- ([#40175](https://github.com/RocketChat/Rocket.Chat/pull/40175)) Fixes an issue where the Omnichannel routing system ignored the `Livechat_accept_chats_with_no_agents` setting. Now, offline agents are correctly considered for assignment when the setting allows it.

- <details><summary>Updated dependencies [21cd54f87de5837fe6c999a44bd15be34b9fe905, 278b84f78360e53792a2e5d7620615039a0e15e9, 12c44d2db65af9f90c741da621164f5738fc19f5, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 4e99ff6c1a99ac569cf444f9de9b5fe5ac3262b2, 8c0e16ca29b393cfa50b425520db48ba5a74f678, f4dfb8ddc2049692371aeb084110b5768151b5df]:</summary>
  - @rocket.chat/model-typings@2.2.0
  - @rocket.chat/core-typings@8.4.0
  - @rocket.chat/rest-typings@8.4.0

  </details>

## 2.2.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.4.0-rc.2
  - @rocket.chat/rest-typings@8.4.0-rc.2
  - @rocket.chat/model-typings@2.2.0-rc.2

  </details>

## 2.2.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.4.0-rc.1
  - @rocket.chat/rest-typings@8.4.0-rc.1
  - @rocket.chat/model-typings@2.2.0-rc.1

  </details>

## 2.1.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.3.2
  - @rocket.chat/model-typings@2.1.4

  </details>

## 2.1.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.3.1
  - @rocket.chat/model-typings@2.1.3

  </details>

## 2.2.0-rc.0

### Minor Changes

- ([#40141](https://github.com/RocketChat/Rocket.Chat/pull/40141)) Adds a new REST endpoint to accept or reject media calls without an active media session

- ([#39535](https://github.com/RocketChat/Rocket.Chat/pull/39535)) Adds externalIds field to livechat visitors for external platform identification.

- ([#39495](https://github.com/RocketChat/Rocket.Chat/pull/39495)) Updates omnichannel routing so agents with `offline` status are always excluded from assignment. The `Livechat_enabled_when_agent_idle` setting now only affects agents with `away` status.

### Patch Changes

- ([#39246](https://github.com/RocketChat/Rocket.Chat/pull/39246)) Fixes an issue where messages appeared as unread even when all active users had read them. Read receipts now correctly ignore deactivated users.

- ([#39905](https://github.com/RocketChat/Rocket.Chat/pull/39905)) Fixes array resorting when appending visitor emails/phones to ensure chat transcripts are sent to the correct registration email.

- ([#40175](https://github.com/RocketChat/Rocket.Chat/pull/40175)) Fixes an issue where the Omnichannel routing system ignored the `Livechat_accept_chats_with_no_agents` setting. Now, offline agents are correctly considered for assignment when the setting allows it.

- <details><summary>Updated dependencies [21cd54f87de5837fe6c999a44bd15be34b9fe905, 278b84f78360e53792a2e5d7620615039a0e15e9, 12c44d2db65af9f90c741da621164f5738fc19f5, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 4e99ff6c1a99ac569cf444f9de9b5fe5ac3262b2, 8c0e16ca29b393cfa50b425520db48ba5a74f678, f4dfb8ddc2049692371aeb084110b5768151b5df]:</summary>
  - @rocket.chat/model-typings@2.2.0-rc.0
  - @rocket.chat/core-typings@8.4.0-rc.0
  - @rocket.chat/rest-typings@8.4.0-rc.0

  </details>

## 2.1.2

### Patch Changes

- ([#39010](https://github.com/RocketChat/Rocket.Chat/pull/39010)) Fixes an authorization issue that allowed users to confirm uploads from other users

- ([#39092](https://github.com/RocketChat/Rocket.Chat/pull/39092)) Fixes main channel scroll position changing when jumping to a thread message from search

- ([#39087](https://github.com/RocketChat/Rocket.Chat/pull/39087)) Fixes race condition causing duplicate open livechat rooms per visitor token.

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- ([#39718](https://github.com/RocketChat/Rocket.Chat/pull/39718)) Fixes an issue where, sometimes, updatedAt was not being set during the subscription creation

- <details><summary>Updated dependencies [602b20a8c570b895eb296ecfe39c9b7fcb12fabd, e2068892bf1ffc88b15ab71ad743cf84e5d31ed5, a4e3c1635d55ec4ce04cbde741426770e43581fb, 539659af22bc19880eda047dfc0b152472ccb65c, 5518503736b72674753e711ba4089d177ab988a5, a4341ec67d1f0413f30bbabfd292d1b0a41728b2, 40253146de8d8f83737e71b0ade7c67e0c295a28, 803b8075514de54c9ff34ba0c9aa3ee5fc3bbe61, 1361a1f4f1e3c0cc3f2a191cef8eccc12a714cde, 2a2701098536b32143003be8d267891978c708c9, 37acece030bc9f39bdaa86ab0130eb818332033e, d8baf395181b70fef9ce448eb509f65b66049615, ddc0ed34b03072362d166f1160104a9332b362e8, d83a1a9753464ee916845b3c88757bbcf76884a5, 4c2e444216efd514ab406fe8e9cd127ef971d566, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, 78b3fe3ef20e3a545b84551ba3f85cb40e862ba7, 98a6c58a38c053c60db2b4d53a9df0e94fecf0ba, 29b453e1def8092a8d78c28736e2bfb24229717b, 39f2e87e1caa6842e69155f033205cfdc4767b9e, c117492ad90d291a361eedc929506f557495caf7, 7c7324184589a15bf3e67b4f0c1cc222f8d48db3]:</summary>
  - @rocket.chat/model-typings@2.1.2
  - @rocket.chat/rest-typings@8.3.0
  - @rocket.chat/tracing@0.0.2
  - @rocket.chat/random@1.2.3
  - @rocket.chat/sha256@1.0.13

  </details>

## 2.1.2-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.3.0-rc.4
  - @rocket.chat/model-typings@2.1.2-rc.4

  </details>

## 2.1.2-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.3.0-rc.3
  - @rocket.chat/model-typings@2.1.2-rc.3

  </details>

## 2.1.2-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.3.0-rc.2
  - @rocket.chat/model-typings@2.1.2-rc.2

  </details>

## 2.1.2-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.3.0-rc.1
  - @rocket.chat/model-typings@2.1.2-rc.1

  </details>

## 2.1.2-rc.0

### Patch Changes

- ([#39010](https://github.com/RocketChat/Rocket.Chat/pull/39010)) Fixes an authorization issue that allowed users to confirm uploads from other users

- ([#39092](https://github.com/RocketChat/Rocket.Chat/pull/39092)) Fixes main channel scroll position changing when jumping to a thread message from search

- ([#39087](https://github.com/RocketChat/Rocket.Chat/pull/39087)) Fixes race condition causing duplicate open livechat rooms per visitor token.

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- ([#39718](https://github.com/RocketChat/Rocket.Chat/pull/39718)) Fixes an issue where, sometimes, updatedAt was not being set during the subscription creation

- <details><summary>Updated dependencies [602b20a8c570b895eb296ecfe39c9b7fcb12fabd, e2068892bf1ffc88b15ab71ad743cf84e5d31ed5, a4e3c1635d55ec4ce04cbde741426770e43581fb, 539659af22bc19880eda047dfc0b152472ccb65c, 5518503736b72674753e711ba4089d177ab988a5, a4341ec67d1f0413f30bbabfd292d1b0a41728b2, 40253146de8d8f83737e71b0ade7c67e0c295a28, 803b8075514de54c9ff34ba0c9aa3ee5fc3bbe61, 1361a1f4f1e3c0cc3f2a191cef8eccc12a714cde, 2a2701098536b32143003be8d267891978c708c9, 37acece030bc9f39bdaa86ab0130eb818332033e, d8baf395181b70fef9ce448eb509f65b66049615, ddc0ed34b03072362d166f1160104a9332b362e8, d83a1a9753464ee916845b3c88757bbcf76884a5, 4c2e444216efd514ab406fe8e9cd127ef971d566, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, 78b3fe3ef20e3a545b84551ba3f85cb40e862ba7, 98a6c58a38c053c60db2b4d53a9df0e94fecf0ba, 29b453e1def8092a8d78c28736e2bfb24229717b, 39f2e87e1caa6842e69155f033205cfdc4767b9e, c117492ad90d291a361eedc929506f557495caf7, 7c7324184589a15bf3e67b4f0c1cc222f8d48db3]:</summary>
  - @rocket.chat/model-typings@2.1.2-rc.0
  - @rocket.chat/rest-typings@8.3.0-rc.0
  - @rocket.chat/tracing@0.0.2-rc.0
  - @rocket.chat/random@1.2.3-rc.0
  - @rocket.chat/sha256@1.0.13-rc.0

  </details>

## 2.1.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.2.1
  - @rocket.chat/model-typings@2.1.1

  </details>

## 2.1.0

### Minor Changes

- ([#38173](https://github.com/RocketChat/Rocket.Chat/pull/38173)) Adds a new endpoint to delete uploaded files individually

### Patch Changes

- ([#37776](https://github.com/RocketChat/Rocket.Chat/pull/37776)) Prevents over-assignment of omnichannel agents beyond their max chats limit in microservices deployments by serializing agent assignment with explicit user-level locking.

- ([#38376](https://github.com/RocketChat/Rocket.Chat/pull/38376)) Fix a validation issue in the `livechat/custom-fields.save` endpoint

- ([#38265](https://github.com/RocketChat/Rocket.Chat/pull/38265)) Fixes endpoints `omnichannel/contacts.update` and `omnichannel/contacts.conflicts` where the contact manager field could not be cleared.

- ([#38568](https://github.com/RocketChat/Rocket.Chat/pull/38568)) Adds automatic cleanup of statistics collection with 1-year retention via TTL index.

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, e57f15845e4df048dd2f08f11aa08215780a2c34, 88da141f3c2af6f91980c7ca8b8777161f99a068, 75d089ca40248af963d7cd2a8034c3c6de6b971e, 3b003e6b69c11b280d55bcc8db2f3e4ae7a4a573, 508b4a17d76dc1cd7d3a55bdba826216f51432e2]:</summary>
  - @rocket.chat/model-typings@2.1.0
  - @rocket.chat/rest-typings@8.2.0

  </details>

## 2.1.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.2.0-rc.2
  - @rocket.chat/model-typings@2.1.0-rc.2

  </details>

## 2.1.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.2.0-rc.1
  - @rocket.chat/model-typings@2.1.0-rc.1

  </details>

## 2.1.0-rc.0

### Minor Changes

- ([#38173](https://github.com/RocketChat/Rocket.Chat/pull/38173)) Adds a new endpoint to delete uploaded files individually

### Patch Changes

- ([#37776](https://github.com/RocketChat/Rocket.Chat/pull/37776)) Prevents over-assignment of omnichannel agents beyond their max chats limit in microservices deployments by serializing agent assignment with explicit user-level locking.

- ([#38376](https://github.com/RocketChat/Rocket.Chat/pull/38376)) Fix a validation issue in the `livechat/custom-fields.save` endpoint

- ([#38265](https://github.com/RocketChat/Rocket.Chat/pull/38265)) Fixes endpoints `omnichannel/contacts.update` and `omnichannel/contacts.conflicts` where the contact manager field could not be cleared.

- ([#38568](https://github.com/RocketChat/Rocket.Chat/pull/38568)) Adds automatic cleanup of statistics collection with 1-year retention via TTL index.

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, e57f15845e4df048dd2f08f11aa08215780a2c34, 88da141f3c2af6f91980c7ca8b8777161f99a068, 75d089ca40248af963d7cd2a8034c3c6de6b971e, 3b003e6b69c11b280d55bcc8db2f3e4ae7a4a573, 508b4a17d76dc1cd7d3a55bdba826216f51432e2]:</summary>
  - @rocket.chat/model-typings@2.1.0-rc.0
  - @rocket.chat/rest-typings@8.2.0-rc.0

  </details>

## 2.0.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.1.1
  - @rocket.chat/model-typings@2.0.3

  </details>

## 2.0.2

### Patch Changes

- ([#38183](https://github.com/RocketChat/Rocket.Chat/pull/38183)) Fixes `/sendEmailAttachment` to support sending multiple file attachments in a single email

- ([#38079](https://github.com/RocketChat/Rocket.Chat/pull/38079)) Fixes a condition where deleting a message with multiple file attachments would not always delete all of those files

- ([#37919](https://github.com/RocketChat/Rocket.Chat/pull/37919)) Makes roomsPerGuest exclude DMs when counting subscriptions, ensuring guest limits apply only to non-DM rooms as per expected behavior.

- ([#38105](https://github.com/RocketChat/Rocket.Chat/pull/38105)) Fixes user deletion not removing thumbnails of images sent by the deleted user

- <details><summary>Updated dependencies [f4fa393fccb6abefbe6fb6550563e8ca21fc792d, fd319d58a621d66c20029fd962ddb24a1a24ecc3, 5c3c52b1fc8b0bd52d4744614ad4d2b8e2e03937, 5fa150953b86ff36face25083ed49e8c97a8044d, 05c415b94cb91907de39a39c6d277579258f334e]:</summary>
  - @rocket.chat/model-typings@2.0.2
  - @rocket.chat/rest-typings@8.1.0

  </details>

## 2.0.2-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.1.0-rc.2
  - @rocket.chat/model-typings@2.0.2-rc.2

  </details>

## 2.0.2-rc.1

### Patch Changes

- <details><summary>Updated dependencies [fd319d58a621d66c20029fd962ddb24a1a24ecc3]:</summary>
  - @rocket.chat/rest-typings@8.1.0-rc.1
  - @rocket.chat/model-typings@2.0.1-rc.1

  </details>

## 2.0.2-rc.0

### Patch Changes

- ([#38183](https://github.com/RocketChat/Rocket.Chat/pull/38183)) Fixes `/sendEmailAttachment` to support sending multiple file attachments in a single email

- ([#38079](https://github.com/RocketChat/Rocket.Chat/pull/38079)) Fixes a condition where deleting a message with multiple file attachments would not always delete all of those files

- ([#37919](https://github.com/RocketChat/Rocket.Chat/pull/37919)) Makes roomsPerGuest exclude DMs when counting subscriptions, ensuring guest limits apply only to non-DM rooms as per expected behavior.

- ([#38105](https://github.com/RocketChat/Rocket.Chat/pull/38105)) Fixes user deletion not removing thumbnails of images sent by the deleted user

- <details><summary>Updated dependencies [f4fa393fccb6abefbe6fb6550563e8ca21fc792d, 5c3c52b1fc8b0bd52d4744614ad4d2b8e2e03937, 5fa150953b86ff36face25083ed49e8c97a8044d, 05c415b94cb91907de39a39c6d277579258f334e]:</summary>
  - @rocket.chat/model-typings@2.0.1-rc.0
  - @rocket.chat/rest-typings@8.1.0-rc.0

  </details>

## 2.0.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.0.1
  - @rocket.chat/model-typings@2.0.1

  </details>

## 2.0.0

### Major Changes

- ([#37672](https://github.com/RocketChat/Rocket.Chat/pull/37672)) Removes deprecated VoIP from Omnichannel

- ([#37672](https://github.com/RocketChat/Rocket.Chat/pull/37672)) Removes Deprecated FreeSwitch integration

### Minor Changes

- ([#37224](https://github.com/RocketChat/Rocket.Chat/pull/37224)) Enhance user's deactivated state handling to correctly distinguish between pending and deactivated users.

- ([#37091](https://github.com/RocketChat/Rocket.Chat/pull/37091)) Adds Attribute Based Access Control (ABAC) for private channels & private teams.

### Patch Changes

- ([#37846](https://github.com/RocketChat/Rocket.Chat/pull/37846)) Fixes /v1/users.logout not marking user sessions as logged out, leaving stale sessions active.

- <details><summary>Updated dependencies [347b8f973440f3e2239f79c00c2d9b430859eef2, b802430fbfdc7fa69a976468dc6dee6f3c4de26f, 872da49986436d2efa65fc42e416b45d706fd59c, ac11ea05ffadeca978c794ff38d5199d9acb2c29, f3f0b273ab49e9d1048ba43d52eb36005274905e, ac11ea05ffadeca978c794ff38d5199d9acb2c29, a1d65f493fdb039d34ef4f65d243a97931763f4b, ddc935727e9a7275813006d9dcaa7fe866610844, a5a7343a835b04812c70699be1b13e54f0e10d48, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, 476a070b0099b95e4c463ee85960c4dcfbd87120, 239f4b1171bcf448cfba345cc90c4b5cd7c21afc, dc67590d14d510b069dee074c55314c56f74bb11, be80b724a636877294b5e5baa501d070941131dd, dccdcc5b4a0da4814f72a020bc4eccb8ea2497d8, 5ac1863be4c6e82666989f4b569928c0805691ff, ec0f8b435dd12c218adffa8892737c7ced4debb8, cb3c5e3455606a045f95f168dae6ed32a387697c, 5b3f93c47a03b628d613a77005e92021cd6cee4b]:</summary>
  - @rocket.chat/rest-typings@8.0.0
  - @rocket.chat/model-typings@2.0.0

  </details>

## 2.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.0.0-rc.5
  - @rocket.chat/model-typings@2.0.0-rc.5

  </details>

## 2.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.0.0-rc.4
  - @rocket.chat/model-typings@2.0.0-rc.4

  </details>

## 2.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.0.0-rc.3
  - @rocket.chat/model-typings@2.0.0-rc.3

  </details>

## 2.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.0.0-rc.2
  - @rocket.chat/model-typings@2.0.0-rc.2

  </details>

## 2.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@8.0.0-rc.1
  - @rocket.chat/model-typings@2.0.0-rc.1

  </details>

## 2.0.0-rc.0

### Major Changes

- ([#37672](https://github.com/RocketChat/Rocket.Chat/pull/37672)) Removes deprecated VoIP from Omnichannel

- ([#37672](https://github.com/RocketChat/Rocket.Chat/pull/37672)) Removes Deprecated FreeSwitch integration

### Minor Changes

- ([#37224](https://github.com/RocketChat/Rocket.Chat/pull/37224)) Enhance user's deactivated state handling to correctly distinguish between pending and deactivated users.

- ([#37091](https://github.com/RocketChat/Rocket.Chat/pull/37091)) Adds Attribute Based Access Control (ABAC) for private channels & private teams.

### Patch Changes

- ([#37846](https://github.com/RocketChat/Rocket.Chat/pull/37846)) Fixes /v1/users.logout not marking user sessions as logged out, leaving stale sessions active.

- <details><summary>Updated dependencies [347b8f973440f3e2239f79c00c2d9b430859eef2, b802430fbfdc7fa69a976468dc6dee6f3c4de26f, 872da49986436d2efa65fc42e416b45d706fd59c, ac11ea05ffadeca978c794ff38d5199d9acb2c29, f3f0b273ab49e9d1048ba43d52eb36005274905e, ac11ea05ffadeca978c794ff38d5199d9acb2c29, a1d65f493fdb039d34ef4f65d243a97931763f4b, ddc935727e9a7275813006d9dcaa7fe866610844, a5a7343a835b04812c70699be1b13e54f0e10d48, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, 476a070b0099b95e4c463ee85960c4dcfbd87120, 239f4b1171bcf448cfba345cc90c4b5cd7c21afc, dc67590d14d510b069dee074c55314c56f74bb11, be80b724a636877294b5e5baa501d070941131dd, dccdcc5b4a0da4814f72a020bc4eccb8ea2497d8, 5ac1863be4c6e82666989f4b569928c0805691ff, ec0f8b435dd12c218adffa8892737c7ced4debb8, cb3c5e3455606a045f95f168dae6ed32a387697c, 5b3f93c47a03b628d613a77005e92021cd6cee4b]:</summary>
  - @rocket.chat/rest-typings@8.0.0-rc.0
  - @rocket.chat/model-typings@2.0.0-rc.0

  </details>

## 1.8.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.13.2
  - @rocket.chat/model-typings@1.9.2

  </details>

## 1.8.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.13.1
  - @rocket.chat/model-typings@1.9.1

  </details>

## 1.8.0

### Minor Changes

- ([#37378](https://github.com/RocketChat/Rocket.Chat/pull/37378)) Introduces in-chat messages for when a voice call ends

### Patch Changes

- ([#36835](https://github.com/RocketChat/Rocket.Chat/pull/36835)) Fixes the capture of lead's email or phone number when the visitor didn't have data already

- <details><summary>Updated dependencies [7f1b834a55b1240c226afde77713262da47f45dc, 035e0c7c387d6c99703513c7c00bf37e86538b71]:</summary>
  - @rocket.chat/model-typings@1.9.0
  - @rocket.chat/rest-typings@7.13.0

  </details>

## 1.8.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.13.0-rc.2
  - @rocket.chat/model-typings@1.9.0-rc.2

  </details>

## 1.8.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.13.0-rc.1
  - @rocket.chat/model-typings@1.9.0-rc.1

  </details>

## 1.8.0-rc.0

### Minor Changes

- ([#37378](https://github.com/RocketChat/Rocket.Chat/pull/37378)) Introduces in-chat messages for when a voice call ends

### Patch Changes

- ([#36835](https://github.com/RocketChat/Rocket.Chat/pull/36835)) Fixes the capture of lead's email or phone number when the visitor didn't have data already

- <details><summary>Updated dependencies [7f1b834a55b1240c226afde77713262da47f45dc, 035e0c7c387d6c99703513c7c00bf37e86538b71]:</summary>
  - @rocket.chat/model-typings@1.9.0-rc.0
  - @rocket.chat/rest-typings@7.13.0-rc.0

  </details>

## 1.7.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.12.2
  - @rocket.chat/model-typings@1.8.3

  </details>

## 1.7.2

### Patch Changes

- ([#37436](https://github.com/RocketChat/Rocket.Chat/pull/37436) by [@dionisio-bot](https://github.com/dionisio-bot)) Fixes the capture of lead's email or phone number when the visitor didn't have data already

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.12.1
  - @rocket.chat/model-typings@1.8.2

  </details>

## 1.7.1

### Patch Changes

- <details><summary>Updated dependencies [48d1442a07e860fefd6991c97e94d6a9de345afe, 4ab2b7fdb9314538d45abdf4474ea9d2409799be, fd4f9b2523dae23518561cdcfa8d931f87d8964d]:</summary>
  - @rocket.chat/rest-typings@7.12.0
  - @rocket.chat/model-typings@1.8.1

  </details>

## 1.7.1-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.12.0-rc.4
  - @rocket.chat/model-typings@1.8.1-rc.4

  </details>

## 1.7.1-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.12.0-rc.3
  - @rocket.chat/model-typings@1.8.1-rc.3

  </details>

## 1.7.1-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.12.0-rc.2
  - @rocket.chat/model-typings@1.8.1-rc.2

  </details>

## 1.7.1-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.12.0-rc.1
  - @rocket.chat/model-typings@1.8.1-rc.1

  </details>

## 1.7.1-rc.0

### Patch Changes

- <details><summary>Updated dependencies [48d1442a07e860fefd6991c97e94d6a9de345afe, 4ab2b7fdb9314538d45abdf4474ea9d2409799be, fd4f9b2523dae23518561cdcfa8d931f87d8964d]:</summary>
  - @rocket.chat/rest-typings@7.12.0-rc.0
  - @rocket.chat/model-typings@1.8.1-rc.0

  </details>

## 1.7.0

### Minor Changes

- ([#36589](https://github.com/RocketChat/Rocket.Chat/pull/36589)) Adds new endpoint to disable Livechat Contacts by its id, with a new permission `delete-livechat-contact`.

### Patch Changes

- ([#36861](https://github.com/RocketChat/Rocket.Chat/pull/36861)) Enable room search by Cyrillic characters in channel names (e.g. "тест").

- <details><summary>Updated dependencies [d76a5578ed0e14fae2a041c0e09d565b28630d76, 8d2ad40c46334aaf35816e52a3b28dc2ac23ce2d, ba793542644d2b725924c4cef253e7d84bc2ff71, 3e177dbd0b65d70bce8587287ba73b30170eb0f7, c5ee569cc3120bb616001fd78687dbf623a6a504, 00611aceec7f158064863f2e829c5a6698687512, c15a47ee1d55118342d0f0ece7af77f6f41132b7, 276c270f34293729182e9ebab61e1ff2c35398fc, 80fbb2eb421253e6066207949eaf2b41871e4428, 90a1759df57814306cbc859409fe041b33db7a39, b74ab6f18ff1343f4835975f663211b005ccc5a1]:</summary>
  - @rocket.chat/rest-typings@7.11.0
  - @rocket.chat/model-typings@1.8.0

  </details>

## 1.7.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.11.0-rc.7
  - @rocket.chat/model-typings@1.8.0-rc.7

  </details>

## 1.7.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.11.0-rc.6
  - @rocket.chat/model-typings@1.8.0-rc.6

  </details>

## 1.7.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.11.0-rc.5
  - @rocket.chat/model-typings@1.8.0-rc.5

  </details>

## 1.7.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.11.0-rc.4
  - @rocket.chat/model-typings@1.8.0-rc.4

  </details>

## 1.7.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.11.0-rc.3
  - @rocket.chat/model-typings@1.8.0-rc.3

  </details>

## 1.7.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/rest-typings@7.11.0-rc.2
- @rocket.chat/model-typings@1.8.0-rc.2

</details>

## 1.7.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.11.0-rc.1
  - @rocket.chat/model-typings@1.8.0-rc.1

  </details>

## 1.7.0-rc.0

### Minor Changes

- ([#36589](https://github.com/RocketChat/Rocket.Chat/pull/36589)) Adds new endpoint to disable Livechat Contacts by its id, with a new permission `delete-livechat-contact`.

### Patch Changes

- ([#36861](https://github.com/RocketChat/Rocket.Chat/pull/36861)) Enable room search by Cyrillic characters in channel names (e.g. "тест").

- <details><summary>Updated dependencies [d76a5578ed0e14fae2a041c0e09d565b28630d76, 8d2ad40c46334aaf35816e52a3b28dc2ac23ce2d, ba793542644d2b725924c4cef253e7d84bc2ff71, 3e177dbd0b65d70bce8587287ba73b30170eb0f7, c5ee569cc3120bb616001fd78687dbf623a6a504, 00611aceec7f158064863f2e829c5a6698687512, c15a47ee1d55118342d0f0ece7af77f6f41132b7, 276c270f34293729182e9ebab61e1ff2c35398fc, 80fbb2eb421253e6066207949eaf2b41871e4428, 90a1759df57814306cbc859409fe041b33db7a39, b74ab6f18ff1343f4835975f663211b005ccc5a1]:</summary>
  - @rocket.chat/rest-typings@7.11.0-rc.0
  - @rocket.chat/model-typings@1.8.0-rc.0

  </details>

## 1.6.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.10.2
  - @rocket.chat/model-typings@1.7.2

  </details>

## 1.6.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
    - @rocket.chat/rest-typings@7.10.1
    - @rocket.chat/model-typings@1.7.1
  </details>

## 1.6.0

### Minor Changes

- ([#36049](https://github.com/RocketChat/Rocket.Chat/pull/36049)) Introduces the side navigation with a new filtering system. The update adds new filters for All, Mentions, Favorites, and Discussions, as well as dedicated filters for Omnichannel conversations and grouping by Teams, Channels, and DMs.
  > This change is being tested under `Enhanced navigation experience` feature preview, in order to check it you need to enabled it

### Patch Changes

- ([#36617](https://github.com/RocketChat/Rocket.Chat/pull/36617)) Allows agents to set a default agent when the chat being transferred ends up in the queue

- ([#36749](https://github.com/RocketChat/Rocket.Chat/pull/36749)) Fixes an issue with Omnichannel inquiries where multiple instances could take the same inquiry from the queue resulting in the same room being assined to multiple agents.

- <details><summary>Updated dependencies [f040b27ff67c31188026a0aed9ba1e9c4f717f08, a54f8837338246842585d037a0d0327a79245811, c5f0be15b31d1de03256f74bd277ad4ab753ada2, b25f05acd07762387fa45d67a1241b982c192f5d, c86fbce9b44942662dc25a599fc12b009fd40a74, 2fea1a79b831999f148505b9442cd584e1b06d09, 2f162a0dca79274d4458a5853afe64c506a7554f, fd32867fd4949bc2951a22075498ccb551cc6bbc, 1ca92c346e45486e9b6afc66566ae38fac65b48f, 5d7dec3a68f7281b4b4531fa708d7fc7589a863c, 17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, dc6acda84bf7452d96f375be3cd97748ed016bfc, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/rest-typings@7.10.0
  - @rocket.chat/model-typings@1.7.0

  </details>

## 1.6.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.10.0-rc.6
  - @rocket.chat/model-typings@1.7.0-rc.6

  </details>

## 1.6.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.10.0-rc.5
  - @rocket.chat/model-typings@1.7.0-rc.5
  </details>

## 1.6.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.10.0-rc.4
  - @rocket.chat/model-typings@1.7.0-rc.4
  </details>

## 1.6.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.10.0-rc.3
  - @rocket.chat/model-typings@1.7.0-rc.3
  </details>

## 1.6.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.10.0-rc.2
  - @rocket.chat/model-typings@1.7.0-rc.2

  </details>

## 1.6.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.10.0-rc.1
  - @rocket.chat/model-typings@1.7.0-rc.1

  </details>

## 1.6.0-rc.0

### Minor Changes

- ([#36049](https://github.com/RocketChat/Rocket.Chat/pull/36049)) Introduces the side navigation with a new filtering system. The update adds new filters for All, Mentions, Favorites, and Discussions, as well as dedicated filters for Omnichannel conversations and grouping by Teams, Channels, and DMs.
  > This change is being tested under `Enhanced navigation experience` feature preview, in order to check it you need to enabled it

### Patch Changes

- ([#36617](https://github.com/RocketChat/Rocket.Chat/pull/36617)) Allows agents to set a default agent when the chat being transferred ends up in the queue

- ([#36749](https://github.com/RocketChat/Rocket.Chat/pull/36749)) Fixes an issue with Omnichannel inquiries where multiple instances could take the same inquiry from the queue resulting in the same room being assined to multiple agents.

- <details><summary>Updated dependencies [f040b27ff67c31188026a0aed9ba1e9c4f717f08, a54f8837338246842585d037a0d0327a79245811, c5f0be15b31d1de03256f74bd277ad4ab753ada2, b25f05acd07762387fa45d67a1241b982c192f5d, c86fbce9b44942662dc25a599fc12b009fd40a74, 2fea1a79b831999f148505b9442cd584e1b06d09, 2f162a0dca79274d4458a5853afe64c506a7554f, fd32867fd4949bc2951a22075498ccb551cc6bbc, 1ca92c346e45486e9b6afc66566ae38fac65b48f, 5d7dec3a68f7281b4b4531fa708d7fc7589a863c, 17bca96ecbf23ea807aba2e6e8abc95ebd66b0d0, dc6acda84bf7452d96f375be3cd97748ed016bfc, c7db598e9f3c2ad47f6a6be2a9ba7078533c245b]:</summary>
  - @rocket.chat/rest-typings@7.10.0-rc.0
  - @rocket.chat/model-typings@1.7.0-rc.0

  </details>

## 1.5.15

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/rest-typings@7.9.3
  - @rocket.chat/model-typings@1.6.15
  </details>

## 1.5.14

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.9.2
  - @rocket.chat/model-typings@1.6.14
  </details>

## 1.5.13

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
    - @rocket.chat/rest-typings@7.9.1
    - @rocket.chat/model-typings@1.6.13
  </details>

## 1.5.12

### Patch Changes

- ([#36345](https://github.com/RocketChat/Rocket.Chat/pull/36345)) Fixes an issue that prevented all custom fields from being saved when multiple updates were issued on a single call

- ([#35006](https://github.com/RocketChat/Rocket.Chat/pull/35006)) Fixes the parsing of FreeSwitch events to properly generate a history of calls on Rocket.Chat

- ([#36449](https://github.com/RocketChat/Rocket.Chat/pull/36449)) Fixes priorities, sla changes & inquiries not being propagated when change streams were not being used

- ([#36228](https://github.com/RocketChat/Rocket.Chat/pull/36228)) Fixes GDPR contact information removal for Omnichannel.

- ([#36235](https://github.com/RocketChat/Rocket.Chat/pull/36235)) Fixes the issue of deactivation emails being sent to users that were removed from AD even if they were not active in the workspace

- <details><summary>Updated dependencies [459f635a5160fcb0f73fb96b267f76145c11b3e4, 0de9318f344b49cb4afbce6bf8b26f943346343d, d4226a564d699e44eb6264095da8de3850071d6b, 6f205101215b4d9890ac62f7acc21257f0cd3cf4, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a, 0b4f3d3c2745ded2c3d299aa6aef01e107cb2de0, 68426bdfae63f7be8db55d17bd40b076290fd102, e5eda7eb5c3e45ff0798559922c732f5b537d023]:</summary>
  - @rocket.chat/model-typings@1.6.12
  - @rocket.chat/rest-typings@7.9.0

  </details>

## 1.5.12-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.9.0-rc.2
  - @rocket.chat/model-typings@1.6.11-rc.2

  </details>

## 1.5.12-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.9.0-rc.1
  - @rocket.chat/model-typings@1.6.11-rc.1

  </details>

## 1.5.12-rc.0

### Patch Changes

- ([#36345](https://github.com/RocketChat/Rocket.Chat/pull/36345)) Fixes an issue that prevented all custom fields from being saved when multiple updates were issued on a single call

- ([#35006](https://github.com/RocketChat/Rocket.Chat/pull/35006)) Fixes the parsing of FreeSwitch events to properly generate a history of calls on Rocket.Chat

- ([#36449](https://github.com/RocketChat/Rocket.Chat/pull/36449)) Fixes priorities, sla changes & inquiries not being propagated when change streams were not being used

- ([#36228](https://github.com/RocketChat/Rocket.Chat/pull/36228)) Fixes GDPR contact information removal for Omnichannel.

- ([#36235](https://github.com/RocketChat/Rocket.Chat/pull/36235)) Fixes the issue of deactivation emails being sent to users that were removed from AD even if they were not active in the workspace

- <details><summary>Updated dependencies [459f635a5160fcb0f73fb96b267f76145c11b3e4, 0de9318f344b49cb4afbce6bf8b26f943346343d, d4226a564d699e44eb6264095da8de3850071d6b, 6f205101215b4d9890ac62f7acc21257f0cd3cf4, fd478a7d45a4505ad53d2d7aec8b44e9bf8fa41a, 0b4f3d3c2745ded2c3d299aa6aef01e107cb2de0, 68426bdfae63f7be8db55d17bd40b076290fd102, e5eda7eb5c3e45ff0798559922c732f5b537d023]:</summary>
  - @rocket.chat/model-typings@1.6.11-rc.0
  - @rocket.chat/rest-typings@7.9.0-rc.0
    </details>

## 1.5.11

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.8.3
  - @rocket.chat/model-typings@1.6.11
    </details>

## 1.5.10

### Patch Changes

- ([#36474](https://github.com/RocketChat/Rocket.Chat/pull/36474) by [@dionisio-bot](https://github.com/dionisio-bot)) Fixes priorities, sla changes & inquiries not being propagated when change streams were not being used

- <details><summary>Updated dependencies [617caa8e7be9c650b96cc1fcc5b836eaa3e7ae39]:</summary>
  - @rocket.chat/model-typings@1.6.10
  - @rocket.chat/rest-typings@7.8.2

  </details>

## 1.5.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.8.1
  - @rocket.chat/model-typings@1.6.9

  </details>

## 1.5.8

### Patch Changes

- ([#36116](https://github.com/RocketChat/Rocket.Chat/pull/36116)) Fixed contacts being marked as `known` after editing a custom field, or resolving conflicts by adding a new model function that only updates the `customFields` or `conflictingFields` prop.

- ([#36236](https://github.com/RocketChat/Rocket.Chat/pull/36236)) Fixes the `channels.counters`, `groups.counters` and `im.counters` endpoint to include only active users in members count.

- ([#36206](https://github.com/RocketChat/Rocket.Chat/pull/36206)) Fixes an issue where overlapping calendar events could cause the user status to stay busy indefinitely

- <details><summary>Updated dependencies [5cd7b20d5fb6def0a76743576eaa19fc0bf01c4c, 1eb53d289e1280b5ac4ce4a6995e7fe28d50601a, da288f69a4c169eee942af73f490e7570fe41cc5, 2f8213e4c5b64201eb11c97e6e33d2488df9089d, 2de3aa60aa84bb262d3748065654b4ca7a000858, d58457d25a9a899ebcc7fd0e1fe11d9d370c50d8]:</summary>
  - @rocket.chat/rest-typings@7.8.0
  - @rocket.chat/model-typings@1.6.8

  </details>

## 1.5.8-rc.9

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.9
  - @rocket.chat/model-typings@1.6.8-rc.9

  </details>

## 1.5.5-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.8
  - @rocket.chat/model-typings@1.6.5-rc.8

  </details>

## 1.5.5-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.7
  - @rocket.chat/model-typings@1.6.5-rc.7

  </details>

## 1.5.5-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.6
  - @rocket.chat/model-typings@1.6.5-rc.6

  </details>

## 1.5.5-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.5
  - @rocket.chat/model-typings@1.6.5-rc.5

  </details>

## 1.5.5-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.4
  - @rocket.chat/model-typings@1.6.5-rc.4

  </details>

## 1.5.5-rc.3

### Patch Changes

- <details><summary>Updated dependencies [d58457d25a9a899ebcc7fd0e1fe11d9d370c50d8]:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.3
  - @rocket.chat/model-typings@1.6.5-rc.3

  </details>

## 1.5.5-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.2
  - @rocket.chat/model-typings@1.6.5-rc.2

  </details>

## 1.5.5-rc.1

## 1.5.8-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.1
  - @rocket.chat/model-typings@1.6.5-rc.1
  </details>

## 1.5.5-rc.0

### Patch Changes

- ([#36116](https://github.com/RocketChat/Rocket.Chat/pull/36116)) Fixed contacts being marked as `known` after editing a custom field, or resolving conflicts by adding a new model function that only updates the `customFields` or `conflictingFields` prop.

- ([#36236](https://github.com/RocketChat/Rocket.Chat/pull/36236)) Fixes the `channels.counters`, `groups.counters` and `im.counters` endpoint to include only active users in members count.

- ([#36206](https://github.com/RocketChat/Rocket.Chat/pull/36206)) Fixes an issue where overlapping calendar events could cause the user status to stay busy indefinitely

- <details><summary>Updated dependencies [5cd7b20d5fb6def0a76743576eaa19fc0bf01c4c, 1eb53d289e1280b5ac4ce4a6995e7fe28d50601a, da288f69a4c169eee942af73f490e7570fe41cc5, 2f8213e4c5b64201eb11c97e6e33d2488df9089d, 2de3aa60aa84bb262d3748065654b4ca7a000858]:</summary>
  - @rocket.chat/rest-typings@7.8.0-rc.0
  - @rocket.chat/model-typings@1.6.5-rc.0

  </details>

## 1.5.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/rest-typings@7.7.4
  - @rocket.chat/model-typings@1.6.7
  </details>

## 1.5.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.7.3
  - @rocket.chat/model-typings@1.6.6

  </details>

## 1.5.5

### Patch Changes

- <details><summary>Updated dependencies [8874a5aab72c962f213d128a54393d95f7dabef8]:</summary>
  - @rocket.chat/rest-typings@7.7.2
  - @rocket.chat/model-typings@1.6.5

  </details>

## 1.5.4

### Patch Changes

- ([#36200](https://github.com/RocketChat/Rocket.Chat/pull/36200) by [@dionisio-bot](https://github.com/dionisio-bot)) Fixed contacts being marked as `known` after editing a custom field, or resolving conflicts by adding a new model function that only updates the `customFields` or `conflictingFields` prop.

- <details><summary>Updated dependencies [016611917a86c738c22f7da4235e3ad38cf81e2a, 710f6b2bc211ba1d06d701f99d17bf2405d19b32]:</summary>
  - @rocket.chat/rest-typings@7.7.1
  - @rocket.chat/model-typings@1.6.4

  </details>

## 1.5.3

### Patch Changes

- ([#35981](https://github.com/RocketChat/Rocket.Chat/pull/35981)) Deprecates the use of MongoDB oplog or Change Streams to receive real time data updates.

  The previous behavior can still be enabled using the environment flag `DISABLE_DB_WATCHERS=false`.

  ⚠️ In future major versions, this flag will be completely removed, and the `@rocket.chat/stream-hub-service` package and the `stream-hub-service` At that time the Docker image will no longer be published.

- ([#35797](https://github.com/RocketChat/Rocket.Chat/pull/35797)) Fixes the room history pruning behavior when filesOnly is true to ensure only file-type attachments are removed, preserving quotes and non-file attachments.

- <details><summary>Updated dependencies [7f9748374a3b04f7880003227cde7058e5ea9a68, 7f9748374a3b04f7880003227cde7058e5ea9a68, 6d36fc25a47281aad298edc6fc3a6e981d279f61, 6d334f21b97f0cb98d9af03be5167ff60198f6c1]:</summary>
  - @rocket.chat/rest-typings@7.7.0
  - @rocket.chat/model-typings@1.6.3

  </details>

## 1.5.3-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.7.0-rc.6
  - @rocket.chat/model-typings@1.6.3-rc.6

  </details>

## 1.5.3-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.7.0-rc.5
  - @rocket.chat/model-typings@1.6.3-rc.5

  </details>

## 1.5.3-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.7.1-rc.4
  - @rocket.chat/model-typings@1.6.3-rc.4

  </details>

## 1.5.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.7.0-rc.3
  - @rocket.chat/model-typings@1.6.1-rc.3
  </details>

## 1.5.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.7.0-rc.2
  - @rocket.chat/model-typings@1.6.1-rc.2

  </details>

## 1.5.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.7.0-rc.1
  - @rocket.chat/model-typings@1.6.1-rc.1

  </details>

## 1.5.3-rc.0

### Patch Changes

- ([#35981](https://github.com/RocketChat/Rocket.Chat/pull/35981)) Deprecates the use of MongoDB oplog or Change Streams to receive real time data updates.

  The previous behavior can still be enabled using the environment flag `DISABLE_DB_WATCHERS=false`.

  ⚠️ In future major versions, this flag will be completely removed, and the `@rocket.chat/stream-hub-service` package and the `stream-hub-service` Docker image will no longer be published.

- ([#35797](https://github.com/RocketChat/Rocket.Chat/pull/35797)) Fixes the room history pruning behavior when filesOnly is true to ensure only file-type attachments are removed, preserving quotes and non-file attachments.

- <details><summary>Updated dependencies [7f9748374a3b04f7880003227cde7058e5ea9a68, 7f9748374a3b04f7880003227cde7058e5ea9a68, 6d36fc25a47281aad298edc6fc3a6e981d279f61, 6d334f21b97f0cb98d9af03be5167ff60198f6c1]:</summary>
  - @rocket.chat/rest-typings@7.7.0-rc.0
  - @rocket.chat/model-typings@1.6.1-rc.0

  </details>

## 1.5.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.6.2
  - @rocket.chat/model-typings@1.6.2
  </details>

## 1.5.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.6.1
  - @rocket.chat/model-typings@1.6.1

  </details>

## 1.5.0

### Minor Changes

- ([#34954](https://github.com/RocketChat/Rocket.Chat/pull/34954) by [@tapiarafael](https://github.com/tapiarafael)) Allows search omnichannel rooms by the exact visitor name using double quotes to have a faster response

- ([#35721](https://github.com/RocketChat/Rocket.Chat/pull/35721)) Enhances the `/api/apps/installed` and `/api/apps/:id/status` endpoints so they get apps' status across the cluster in High-Availability and Microservices deployments

- ([#34494](https://github.com/RocketChat/Rocket.Chat/pull/34494)) Implements auditing events for `/v1/users.update` API endpoint

### Patch Changes

- ([#35497](https://github.com/RocketChat/Rocket.Chat/pull/35497)) Fixes an issue where the app's logs index was not being created by default sometimes, also set to be always 30 days

- ([#35722](https://github.com/RocketChat/Rocket.Chat/pull/35722)) Fixes the behavior of "Maximum number of simultaneous chats" settings, making them more predictable. Previously, we applied a single limit per operation, being the order: `Department > Agent > Global`. This caused the department limit to take prescedence over agent's specific limit, causing some unwanted side effects.

  The new way of applying the filter is as follows:

  - An agent can accept chats from multiple departments, respecting each department’s limit individually.
  - The total number of active chats (across all departments) must not exceed the configured Agent-Level or Global limit.
  - If neither the Agent-Level nor Global Limit is set, only department-specific limits apply.
  - If no limits are set at any level, there is no restriction on the number of chats an agent can handle.

- ([#35618](https://github.com/RocketChat/Rocket.Chat/pull/35618)) Fixes an issue when sending a message on an omnichannel room would cause the web client to fetch the room data again.

- <details><summary>Updated dependencies [45a93a7713546ed2e3e0b3988e1f989371ebf53a, 5f11fea4ab1dc149f82b7d8c5fc556a2cf09fa5e, d8eb824d242cbbeafb11b1c4a806860e4541ba79, 47ae69912cd90743e7bf836fdee4be481a01bbba]:</summary>
  - @rocket.chat/model-typings@1.6.0
  - @rocket.chat/rest-typings@7.6.0

  </details>

## 1.5.0-rc.8

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.6.0-rc.8
  - @rocket.chat/model-typings@1.6.0-rc.8

  </details>

## 1.5.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.6.0-rc.7
  - @rocket.chat/model-typings@1.6.0-rc.7

  </details>

## 1.5.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.6.0-rc.6
  - @rocket.chat/model-typings@1.6.0-rc.6

  </details>

## 1.5.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.6.0-rc.5
  - @rocket.chat/model-typings@1.6.0-rc.5

  </details>

## 1.5.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.6.0-rc.4
  - @rocket.chat/model-typings@1.6.0-rc.4

  </details>

## 1.5.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.6.0-rc.3
  - @rocket.chat/model-typings@1.6.0-rc.3

  </details>

## 1.5.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.6.0-rc.2
  - @rocket.chat/model-typings@1.6.0-rc.2

  </details>

## 1.5.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.6.0-rc.1
  - @rocket.chat/model-typings@1.6.0-rc.1

  </details>

## 1.5.0-rc.0

### Minor Changes

- ([#34954](https://github.com/RocketChat/Rocket.Chat/pull/34954) by [@tapiarafael](https://github.com/tapiarafael)) Allows search omnichannel rooms by the exact visitor name using double quotes to have a faster response

- ([#35721](https://github.com/RocketChat/Rocket.Chat/pull/35721)) Enhances the `/api/apps/installed` and `/api/apps/:id/status` endpoints so they get apps' status across the cluster in High-Availability and Microservices deployments

- ([#34494](https://github.com/RocketChat/Rocket.Chat/pull/34494)) Implements auditing events for `/v1/users.update` API endpoint

### Patch Changes

- ([#35497](https://github.com/RocketChat/Rocket.Chat/pull/35497)) Fixes an issue where the app's logs index was not being created by default sometimes, also set to be always 30 days

- ([#35722](https://github.com/RocketChat/Rocket.Chat/pull/35722)) Fixes the behavior of "Maximum number of simultaneous chats" settings, making them more predictable. Previously, we applied a single limit per operation, being the order: `Department > Agent > Global`. This caused the department limit to take prescedence over agent's specific limit, causing some unwanted side effects.

  The new way of applying the filter is as follows:

  - An agent can accept chats from multiple departments, respecting each department’s limit individually.
  - The total number of active chats (across all departments) must not exceed the configured Agent-Level or Global limit.
  - If neither the Agent-Level nor Global Limit is set, only department-specific limits apply.
  - If no limits are set at any level, there is no restriction on the number of chats an agent can handle.

- ([#35618](https://github.com/RocketChat/Rocket.Chat/pull/35618)) Fixes an issue when sending a message on an omnichannel room would cause the web client to fetch the room data again.

- <details><summary>Updated dependencies [45a93a7713546ed2e3e0b3988e1f989371ebf53a, 5f11fea4ab1dc149f82b7d8c5fc556a2cf09fa5e, d8eb824d242cbbeafb11b1c4a806860e4541ba79, 47ae69912cd90743e7bf836fdee4be481a01bbba]:</summary>
  - @rocket.chat/model-typings@1.6.0-rc.0
  - @rocket.chat/rest-typings@7.6.0-rc.0

  </details>

## 1.4.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.5.1
  - @rocket.chat/model-typings@1.5.1

  </details>

## 1.4.0

### Minor Changes

- ([#35370](https://github.com/RocketChat/Rocket.Chat/pull/35370)) Adds a new "Unit" field to the create/edit department page, allowing users to specify a business unit when creating or editing a department.

- ([#35474](https://github.com/RocketChat/Rocket.Chat/pull/35474)) Adds automatic presence sync based on calendar events, updating the user’s status to “busy” when a meeting starts and reverting it afterward.

### Patch Changes

- ([#35374](https://github.com/RocketChat/Rocket.Chat/pull/35374)) Enforces app limitations on license downgrade by disabling premium marketplace apps, limiting marketplace apps to the oldest 5, and disabling private apps unless grandfathered based on historical statistics.

- ([#35456](https://github.com/RocketChat/Rocket.Chat/pull/35456)) Fixes an issue wit airgapped restrictions being incorrectly applied.

- <details><summary>Updated dependencies [4ce00382e9877c4d9241747fdd4f4223d70b58a7, 3b5406172c5575f09e9f5a2cb3ff99122900afde, c904862b1496cab943e97d28b36d3a24deac21c1, 96432420860651a3279069111972af6ec18c3b8a, cc4111cf0b1458dd97369baf8969734f337650dc, bb4ff0db3dcedcc715eb4b69b3f8d5c79ce0cb5f]:</summary>
  - @rocket.chat/rest-typings@7.5.0
  - @rocket.chat/model-typings@1.5.0

  </details>

## 1.4.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.5.0-rc.5
  - @rocket.chat/model-typings@1.5.0-rc.5

  </details>

## 1.4.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.5.0-rc.4
  - @rocket.chat/model-typings@1.5.0-rc.4

  </details>

## 1.4.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.5.0-rc.3
  - @rocket.chat/model-typings@1.5.0-rc.3

  </details>

## 1.4.0-rc.2

### Minor Changes

- ([#35474](https://github.com/RocketChat/Rocket.Chat/pull/35474)) Adds automatic presence sync based on calendar events, updating the user’s status to “busy” when a meeting starts and reverting it afterward.

### Patch Changes

- <details><summary>Updated dependencies [cc4111cf0b1458dd97369baf8969734f337650dc]:</summary>
  - @rocket.chat/rest-typings@7.5.0-rc.2
  - @rocket.chat/model-typings@1.5.0-rc.2

  </details>

## 1.4.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.5.0-rc.1
  - @rocket.chat/model-typings@1.5.0-rc.1

  </details>

## 1.4.0-rc.0

### Minor Changes

- ([#35370](https://github.com/RocketChat/Rocket.Chat/pull/35370)) Adds a new "Unit" field to the create/edit department page, allowing users to specify a business unit when creating or editing a department.

### Patch Changes

- ([#35374](https://github.com/RocketChat/Rocket.Chat/pull/35374)) Enforces app limitations on license downgrade by disabling premium marketplace apps, limiting marketplace apps to the oldest 5, and disabling private apps unless grandfathered based on historical statistics.

- ([#35456](https://github.com/RocketChat/Rocket.Chat/pull/35456)) Fixes an issue wit airgapped restrictions being incorrectly applied.

- <details><summary>Updated dependencies [4ce00382e9877c4d9241747fdd4f4223d70b58a7, 3b5406172c5575f09e9f5a2cb3ff99122900afde, c904862b1496cab943e97d28b36d3a24deac21c1, 96432420860651a3279069111972af6ec18c3b8a, bb4ff0db3dcedcc715eb4b69b3f8d5c79ce0cb5f]:</summary>
  - @rocket.chat/rest-typings@7.5.0-rc.0
  - @rocket.chat/model-typings@1.5.0-rc.0

  </details>

## 1.3.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.4.1
  - @rocket.chat/model-typings@1.4.1

  </details>

## 1.3.0

### Minor Changes

- ([#34208](https://github.com/RocketChat/Rocket.Chat/pull/34208)) Adds a new endpoint `rooms.hide` to hide rooms of any type when provided with the room's ID

- ([#35147](https://github.com/RocketChat/Rocket.Chat/pull/35147)) Allows users to filter by multiple departments & by livechat units on `livechat/rooms` endpoint.

- ([#34958](https://github.com/RocketChat/Rocket.Chat/pull/34958)) Makes Omnichannel converstion start process transactional.

- ([#35208](https://github.com/RocketChat/Rocket.Chat/pull/35208)) Adds the Leader group to rooms' members list for better role visibility and consistency.

### Patch Changes

- ([#35029](https://github.com/RocketChat/Rocket.Chat/pull/35029)) Fixes a bug that caused routing algorithms to ignore the `Livechat_enabled_when_agent_idle` setting, effectively ignoring idle users from being assigned to inquiries.

- <details><summary>Updated dependencies [eba8e364e4bef7ed71ebb527738515e8f7914ec7, d5175eeb5be81bab061e5ff8c6991c589bfeb0f4, 0df16c4ca50a6ad8613cfdc11a8ef6cb216fb6a4, f80ac66b006080313f4aa5a04706ff9c8790622b, dee90e0791de41997e6df6149c4fe07d3a12c003, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, be5031a21bdcda31270d53d319f7d183e77d84d7]:</summary>
  - @rocket.chat/rest-typings@7.4.0
  - @rocket.chat/model-typings@1.4.0

  </details>

## 1.3.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.4.0-rc.5
  - @rocket.chat/model-typings@1.4.0-rc.5

  </details>

## 1.3.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.4.0-rc.4
  - @rocket.chat/model-typings@1.4.0-rc.4

  </details>

## 1.3.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.4.0-rc.3
  - @rocket.chat/model-typings@1.4.0-rc.3
  </details>

## 1.3.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.4.0-rc.2
  - @rocket.chat/model-typings@1.4.0-rc.2

  </details>

## 1.3.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.4.0-rc.1
  - @rocket.chat/model-typings@1.4.0-rc.1

  </details>

## 1.3.0-rc.0

### Minor Changes

- ([#34208](https://github.com/RocketChat/Rocket.Chat/pull/34208)) Adds a new endpoint `rooms.hide` to hide rooms of any type when provided with the room's ID

- ([#35147](https://github.com/RocketChat/Rocket.Chat/pull/35147)) Allows users to filter by multiple departments & by livechat units on `livechat/rooms` endpoint.

- ([#34958](https://github.com/RocketChat/Rocket.Chat/pull/34958)) Makes Omnichannel converstion start process transactional.

- ([#35208](https://github.com/RocketChat/Rocket.Chat/pull/35208)) Adds the Leader group to rooms' members list for better role visibility and consistency.

### Patch Changes

- ([#35029](https://github.com/RocketChat/Rocket.Chat/pull/35029)) Fixes a bug that caused routing algorithms to ignore the `Livechat_enabled_when_agent_idle` setting, effectively ignoring idle users from being assigned to inquiries.

- <details><summary>Updated dependencies [eba8e364e4bef7ed71ebb527738515e8f7914ec7, d5175eeb5be81bab061e5ff8c6991c589bfeb0f4, 0df16c4ca50a6ad8613cfdc11a8ef6cb216fb6a4, f80ac66b006080313f4aa5a04706ff9c8790622b, dee90e0791de41997e6df6149c4fe07d3a12c003, f85da08765a9d3f8c5aabd9291fd08be6dfdeb85, be5031a21bdcda31270d53d319f7d183e77d84d7]:</summary>
  - @rocket.chat/rest-typings@7.4.0-rc.0
  - @rocket.chat/model-typings@1.4.0-rc.0

  </details>

## 1.2.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.3.3
  - @rocket.chat/model-typings@1.3.3
  </details>

## 1.2.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.3.2
  - @rocket.chat/model-typings@1.3.2

  </details>

## 1.2.1

### Patch Changes

- ([#35112](https://github.com/RocketChat/Rocket.Chat/pull/35112) by [@dionisio-bot](https://github.com/dionisio-bot)) Fixes the queue processing of Omnichannel's waiting queue focusing on 3 main areas:
  - Changes the way we fetch the queue list to not append the public queue by default. This makes the server to not run the public queue always (as it is now) even if there was no work to be done.
  - Changes how the queue executes: previously, it was executed in a kind of chain: We fetched a list of "queues", then we took one, processed it, and after that we scheduled the next run, which could take some time. Now, every TIMEOUT, server will try to process all the queues, 1 by 1, and then schedule the next run for all queues after TIMEOUT. This should speed up chat assignment and reduce waiting time when waiting queue is enabled.
  - Removes the unlockAndRequeue and replcaes it with just unlock. This change shouldn't be noticeable. The original idea of the requeueing was to iterate over the inquiries when 1 wasn't being able to be taken. Idea was to avoid blocking the queue by rotating them instead of fetching the same until it gets routed, however this never worked cause we never modified the global sorting for the inquiries and it kept using the ts as the sorting, which returned always the oldest and ignored the requeing. So we're removing those extra steps as well.
- <details><summary>Updated dependencies [b7905dfebe48d27d0d774fb23cc579ea9dfd01f4]:</summary>
  - @rocket.chat/model-typings@1.3.1
  - @rocket.chat/rest-typings@7.3.1

  </details>

## 1.2.0

### Minor Changes

- ([#34948](https://github.com/RocketChat/Rocket.Chat/pull/34948)) Adds voice calls data to statistics

### Patch Changes

- ([#34858](https://github.com/RocketChat/Rocket.Chat/pull/34858)) Fixes an issue that prevented the apps-engine from reestablishing communications with subprocesses in some cases

- ([#35009](https://github.com/RocketChat/Rocket.Chat/pull/35009)) Fix an issue with apps installations via Marketplace

- <details><summary>Updated dependencies [79cba772bd8ae0a1e084687b47e05f312e85078a, 5506c406f4a22145ece065ad2b797225e94423ca, c75d771c410579d3d7eaabb379871456ded1b111, 8942b0032af976738a7c602fa389803dda30c0dc, 1f54b733eaa91e602baaff74f113c7ef16ddaa89, c0fa1c884cccab47f4e68dd81457c424cf176f11, b4ce5797b7fc52e851aa4afc54c4617fc12cbf72, c8e8518011b8b7d318a2bb2f26b897b196421d76]:</summary>
  - @rocket.chat/model-typings@1.3.0
  - @rocket.chat/sha256@1.0.12
  - @rocket.chat/rest-typings@7.3.0

  </details>

## 1.2.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.3.0-rc.5
  - @rocket.chat/model-typings@1.3.0-rc.5

  </details>

## 1.2.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.3.0-rc.4
  - @rocket.chat/model-typings@1.3.0-rc.4

  </details>

## 1.2.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.3.0-rc.3
  - @rocket.chat/model-typings@1.3.0-rc.3

  </details>

## 1.2.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.3.0-rc.2
  - @rocket.chat/model-typings@1.3.0-rc.2

  </details>

## 1.2.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/rest-typings@7.3.0-rc.1
  - @rocket.chat/model-typings@1.3.0-rc.1

  </details>

## 1.2.0-rc.0

### Minor Changes

- ([#34948](https://github.com/RocketChat/Rocket.Chat/pull/34948)) Adds voice calls data to statistics

### Patch Changes

- ([#34858](https://github.com/RocketChat/Rocket.Chat/pull/34858)) Fixes an issue that prevented the apps-engine from reestablishing communications with subprocesses in some cases

- <details><summary>Updated dependencies [79cba772bd8ae0a1e084687b47e05f312e85078a, 5506c406f4a22145ece065ad2b797225e94423ca, c75d771c410579d3d7eaabb379871456ded1b111, 8942b0032af976738a7c602fa389803dda30c0dc, 1f54b733eaa91e602baaff74f113c7ef16ddaa89, b4ce5797b7fc52e851aa4afc54c4617fc12cbf72, c8e8518011b8b7d318a2bb2f26b897b196421d76]:</summary>
  - @rocket.chat/model-typings@1.3.0-rc.0
  - @rocket.chat/sha256@1.0.12-rc.0
  - @rocket.chat/rest-typings@7.3.0-rc.0

  </details>

## 1.1.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@1.2.1

  </details>

## 1.1.0

### Minor Changes

- ([#34004](https://github.com/RocketChat/Rocket.Chat/pull/34004)) Allows Rocket.Chat to store call events.

### Patch Changes

- ([#34858](https://github.com/RocketChat/Rocket.Chat/pull/34858)) Fixes an issue that prevented the apps-engine from reestablishing communications with subprocesses in some cases

- <details><summary>Updated dependencies [76f6239ff1a9f34f163c03c140c4ceba62563b4e, f11efb4011db4efcdbf978d4b76671028daeed6e, 47f24c2fb795eee33cb021d56508298b8a548eec, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e]:</summary>
  - @rocket.chat/model-typings@1.2.0

  </details>

## 1.1.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@1.2.0-rc.3

  </details>

## 1.1.0-rc.2

### Patch Changes

- ([#34858](https://github.com/RocketChat/Rocket.Chat/pull/34858)) Fixes an issue that prevented the apps-engine from reestablishing communications with subprocesses in some cases

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@1.2.0-rc.2

  </details>

## 1.1.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@1.2.0-rc.1

  </details>

## 1.1.0-rc.0

### Minor Changes

- ([#34004](https://github.com/RocketChat/Rocket.Chat/pull/34004)) Allows Rocket.Chat to store call events.

### Patch Changes

- <details><summary>Updated dependencies [76f6239ff1a9f34f163c03c140c4ceba62563b4e, f11efb4011db4efcdbf978d4b76671028daeed6e, 47f24c2fb795eee33cb021d56508298b8a548eec, 76f6239ff1a9f34f163c03c140c4ceba62563b4e, 475120dc19fb8cc400fd8af21559cd6f3cc17eb8, 2e4af86f6463166ba4d0b37b153b89ab246e112a, 76f6239ff1a9f34f163c03c140c4ceba62563b4e]:</summary>
  - @rocket.chat/model-typings@1.2.0-rc.0

  </details>

## 1.0.1

### Patch Changes

- <details><summary>Updated dependencies [80e36bfc3938775eb26aa5576f1b9b98896e1cc4, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0]:</summary>
  - @rocket.chat/model-typings@1.1.0

  </details>

## 1.0.1-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@1.1.0-rc.3

  </details>

## 1.0.1-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@1.1.0-rc.2

  </details>

## 1.0.1-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@1.1.0-rc.1

  </details>

## 1.0.1-rc.0

### Patch Changes

- <details><summary>Updated dependencies [80e36bfc3938775eb26aa5576f1b9b98896e1cc4, 32d93a0666fa1cbe857d02889e93d9bbf45bd4f0]:</summary>
  - @rocket.chat/model-typings@1.1.0-rc.0

  </details>

## 1.0.0

### Major Changes

- ([#32856](https://github.com/RocketChat/Rocket.Chat/pull/32856)) Adds a new collection to store all the workspace cloud tokens to defer the race condition management to MongoDB instead of having to handle it within the settings cache.
  Removes the Cloud_Workspace_Access_Token & Cloud_Workspace_Access_Token_Expires_At settings since they are not going to be used anymore.

### Patch Changes

- <details><summary>Updated dependencies [bcacbb1cee, d9fe5bbe0b, b338807d76, 03d148524b]:</summary>
  - @rocket.chat/model-typings@1.0.0

  </details>

## 1.0.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@1.0.0-rc.6

  </details>

## 1.0.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@1.0.0-rc.5

  </details>

## 1.0.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@1.0.0-rc.4

  </details>

## 1.0.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@1.0.0-rc.3

  </details>

## 1.0.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@1.0.0-rc.2

  </details>

## 1.0.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@1.0.0-rc.1

  </details>

## 1.0.0-rc.0

### Major Changes

- ([#32856](https://github.com/RocketChat/Rocket.Chat/pull/32856)) Adds a new collection to store all the workspace cloud tokens to defer the race condition management to MongoDB instead of having to handle it within the settings cache.
  Removes the Cloud_Workspace_Access_Token & Cloud_Workspace_Access_Token_Expires_At settings since they are not going to be used anymore.

### Patch Changes

- <details><summary>Updated dependencies [7726d68374, bcacbb1cee, d9fe5bbe0b, b338807d76, 03d148524b]:</summary>
  - @rocket.chat/model-typings@1.0.0-rc.0

  </details>

## 0.3.0

### Minor Changes

- ([#32693](https://github.com/RocketChat/Rocket.Chat/pull/32693)) Introduced "create contacts" endpoint to omnichannel

### Patch Changes

- <details><summary>Updated dependencies [9a38c8e13f, 927710d778, 3a161c4310, 12d6307998]:</summary>
  - @rocket.chat/model-typings@0.8.0

  </details>

## 0.3.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.8.0-rc.6

  </details>

## 0.3.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.8.0-rc.5

  </details>

## 0.3.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.8.0-rc.4

  </details>

## 0.3.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.8.0-rc.3

  </details>

## 0.3.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.8.0-rc.2

  </details>

## 0.3.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.8.0-rc.1

  </details>

## 0.3.0-rc.0

### Minor Changes

- ([#32693](https://github.com/RocketChat/Rocket.Chat/pull/32693)) Introduced "create contacts" endpoint to omnichannel

### Patch Changes

- <details><summary>Updated dependencies [9a38c8e13f, 927710d778, 3a161c4310, 12d6307998]:</summary>
  - @rocket.chat/model-typings@0.8.0-rc.0

  </details>

## 0.2.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.7.1

  </details>

## 0.2.3

### Patch Changes

- <details><summary>Updated dependencies [7f88158036, a14c0678bb, e28be46db7]:</summary>
  - @rocket.chat/model-typings@0.7.0

  </details>

## 0.2.3-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.7.0-rc.6

  </details>

## 0.2.3-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.7.0-rc.5

  </details>

## 0.2.3-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.7.0-rc.4

  </details>

## 0.2.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.7.0-rc.3

  </details>

## 0.2.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.7.0-rc.2

  </details>

## 0.2.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.7.0-rc.1

  </details>

## 0.2.3-rc.0

### Patch Changes

- <details><summary>Updated dependencies [7f88158036, a14c0678bb, e28be46db7]:</summary>
  - @rocket.chat/model-typings@0.7.0-rc.0

  </details>

## 0.2.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.6.2

  </details>

## 0.2.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.6.1

  </details>

## 0.2.0

### Minor Changes

- ([#32793](https://github.com/RocketChat/Rocket.Chat/pull/32793)) New Feature: Video Conference Persistent Chat.
  This feature provides a discussion id for conference provider apps to store the chat messages exchanged during the conferences, so that those users may then access those messages again at any time through Rocket.Chat.

### Patch Changes

- <details><summary>Updated dependencies [439faa87d3, 03c8b066f9, 2d89a0c448, 439faa87d3, 264d7d5496]:</summary>
  - @rocket.chat/model-typings@0.6.0

  </details>

## 0.2.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.6.0-rc.6

  </details>

## 0.2.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.6.0-rc.5

  </details>

## 0.2.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.6.0-rc.4

  </details>

## 0.2.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.6.0-rc.3

  </details>

## 0.2.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.6.0-rc.2

  </details>

## 0.2.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.6.0-rc.1
  </details>

## 0.2.0-rc.0

### Minor Changes

- ([#32793](https://github.com/RocketChat/Rocket.Chat/pull/32793)) New Feature: Video Conference Persistent Chat.
  This feature provides a discussion id for conference provider apps to store the chat messages exchanged during the conferences, so that those users may then access those messages again at any time through Rocket.Chat.

### Patch Changes

- <details><summary>Updated dependencies [439faa87d3, 03c8b066f9, 2d89a0c448, 439faa87d3, 264d7d5496]:</summary>
  - @rocket.chat/model-typings@0.6.0-rc.0

  </details>

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.5.2
  </details>

## 0.1.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.5.1

  </details>

## 0.1.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [eaf2f11a6c, f75a2cb4bb, 4f72d62aa7]:</summary>
  - @rocket.chat/model-typings@0.5.0

  </details>

## 0.1.0-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.5.0-rc.7

  </details>

## 0.1.0-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.5.0-rc.6

  </details>

## 0.1.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.5.0-rc.5

  </details>

## 0.1.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.5.0-rc.4

  </details>

## 0.1.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.5.0-rc.3

  </details>

## 0.1.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.5.0-rc.2

  </details>

## 0.1.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.5.0-rc.1

  </details>

## 0.1.0-rc.0

### Minor Changes

- ([#31821](https://github.com/RocketChat/Rocket.Chat/pull/31821)) New runtime for apps in the Apps-Engine based on the Deno platform

### Patch Changes

- <details><summary>Updated dependencies [eaf2f11a6c, f75a2cb4bb, 4f72d62aa7]:</summary>
  - @rocket.chat/model-typings@0.5.0-rc.0

## 0.0.42

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.4.4

  </details>

## 0.0.41

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.4.3

  </details>

## 0.0.40

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.4.2

  </details>

## 0.0.39

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.4.1

  </details>

## 0.0.39-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.4.1-rc.2

  </details>

## 0.0.39-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.4.1-rc.1

  </details>

## 0.0.39-rc.0

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.4.1-rc.0

  </details>

## 0.0.38

### Patch Changes

- <details><summary>Updated dependencies [da45cb6998]:</summary>
  - @rocket.chat/model-typings@0.4.0

  </details>

## 0.0.38-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.4.0-rc.2

  </details>

## 0.0.38-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.4.0-rc.1

  </details>

## 0.0.38-rc.0

### Patch Changes

- <details><summary>Updated dependencies [da45cb6998]:</summary>
  - @rocket.chat/model-typings@0.4.0-rc.0

## 0.0.37

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.3.9

  </details>

## 0.0.36

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.3.8

  </details>

## 0.0.35

### Patch Changes

- ([#32056](https://github.com/RocketChat/Rocket.Chat/pull/32056)) Fix proxified model props were missing context before attribution

- <details><summary>Updated dependencies [0570f6740a]:</summary>
  - @rocket.chat/model-typings@0.3.7

  </details>

## 0.0.35-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.3.7-rc.4

  </details>

## 0.0.35-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.3.7-rc.3

  </details>

## 0.0.35-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.3.7-rc.2

  </details>

## 0.0.35-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.3.7-rc.1

  </details>

## 0.0.35-rc.0

### Patch Changes

- ([#32056](https://github.com/RocketChat/Rocket.Chat/pull/32056)) Fix proxified model props were missing context before attribution

- <details><summary>Updated dependencies [0570f6740a]:</summary>
  - @rocket.chat/model-typings@0.3.7-rc.0

  </details>

## 0.0.34

### Patch Changes

- ([#32056](https://github.com/RocketChat/Rocket.Chat/pull/32056)) Fix proxified model props were missing context before attribution

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.3.6

  </details>

## 0.0.33

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.3.5

  </details>

## 0.0.32

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.3.4

  </details>

## 0.0.31

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.3.3

  </details>

## 0.0.30

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.3.2

  </details>

## 0.0.29

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.3.1

  </details>

## 0.0.28

### Patch Changes

- ([#31138](https://github.com/RocketChat/Rocket.Chat/pull/31138)) feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo

- <details><summary>Updated dependencies [b223cbde14, fae558bd5d, 2260c04ec6, c8ab6583dc, e7d3cdeef0, b4b2cd20a8]:</summary>
  - @rocket.chat/model-typings@0.3.0

  </details>

## 0.0.28-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.3.0-rc.7

  </details>

## 0.0.28-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.3.0-rc.6

  </details>

## 0.0.28-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/model-typings@0.3.0-rc.5

  </details>

## 0.0.28-rc.4

### Patch Changes

- @rocket.chat/model-typings@0.3.0-rc.4

## 0.0.28-rc.3

### Patch Changes

- @rocket.chat/model-typings@0.3.0-rc.3

## 0.0.28-rc.2

### Patch Changes

- @rocket.chat/model-typings@0.3.0-rc.2

## 0.0.28-rc.1

### Patch Changes

- @rocket.chat/model-typings@0.3.0-rc.1

## 0.0.28-rc.0

### Patch Changes

- b223cbde14: feat(uikit): Move `@rocket.chat/ui-kit` package to the main monorepo
- Updated dependencies [b223cbde14]
- Updated dependencies [fae558bd5d]
- Updated dependencies [2260c04ec6]
- Updated dependencies [c8ab6583dc]
- Updated dependencies [e7d3cdeef0]
- Updated dependencies [b4b2cd20a8]
  - @rocket.chat/model-typings@0.3.0-rc.0

## 0.0.27

### Patch Changes

- @rocket.chat/model-typings@0.2.3

## 0.0.26

### Patch Changes

- @rocket.chat/model-typings@0.2.2

## 0.0.25

### Patch Changes

- @rocket.chat/model-typings@0.2.1

## 0.0.24

### Patch Changes

- Updated dependencies [dea1fe9191]
- Updated dependencies [223dce18a3]
- Updated dependencies [ec1b2b9846]
- Updated dependencies [5f81a0f3cb]
  - @rocket.chat/model-typings@0.2.0

## 0.0.24-rc.12

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.19

## 0.0.24-rc.11

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.18

## 0.0.24-rc.10

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.17

## 0.0.24-rc.9

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.16

## 0.0.24-rc.8

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.15

## 0.0.24-rc.7

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.14

## 0.0.24-rc.6

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.13

## 0.0.24-rc.5

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.12

## 0.0.24-rc.4

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.11

## 0.0.24-rc.3

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.10

## 0.0.24-rc.2

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.9

## 0.0.24-rc.1

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.8

## 0.0.21-rc.7

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.7

## 0.0.21-rc.6

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.6

## 0.0.21-rc.5

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.5

## 0.0.21-rc.4

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.4

## 0.0.21-rc.3

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.3

## 0.0.21-rc.2

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.2

## 0.0.21-rc.1

### Patch Changes

- @rocket.chat/model-typings@0.2.0-rc.1

## 0.0.21-rc.0

### Patch Changes

- Updated dependencies [dea1fe9191]
- Updated dependencies [223dce18a3]
- Updated dependencies [ec1b2b9846]
- Updated dependencies [5f81a0f3cb]
  - @rocket.chat/model-typings@0.2.0-rc.0

## 0.0.23

### Patch Changes

- @rocket.chat/model-typings@0.1.8

## 0.0.22

### Patch Changes

- @rocket.chat/model-typings@0.1.7

## 0.0.21

### Patch Changes

- @rocket.chat/model-typings@0.1.6

## 0.0.20

### Patch Changes

- @rocket.chat/model-typings@0.1.5

## 0.0.19

### Patch Changes

- @rocket.chat/model-typings@0.1.4

## 0.0.18

### Patch Changes

- @rocket.chat/model-typings@0.1.3

## 0.0.17

### Patch Changes

- @rocket.chat/model-typings@0.1.2

## 0.0.16

### Patch Changes

- @rocket.chat/model-typings@0.1.1

## 0.0.15

### Patch Changes

- Updated dependencies [4186eecf05]
- Updated dependencies [8a59855fcf]
- Updated dependencies [5cee21468e]
- Updated dependencies [aaefe865a7]
- Updated dependencies [f556518fa1]
- Updated dependencies [ead7c7bef2]
- Updated dependencies [61128364d6]
  - @rocket.chat/model-typings@0.1.0

## 0.0.15-rc.5

### Patch Changes

- @rocket.chat/model-typings@0.1.0-rc.5

## 0.0.14-rc.4

### Patch Changes

- @rocket.chat/model-typings@0.1.0-rc.4

## 0.0.14-rc.3

### Patch Changes

- @rocket.chat/model-typings@0.1.0-rc.3

## 0.0.14-rc.2

### Patch Changes

- @rocket.chat/model-typings@0.1.0-rc.2

## 0.0.14-rc.1

### Patch Changes

- @rocket.chat/model-typings@0.1.0-rc.1

## 0.0.14-rc.0

### Patch Changes

- Updated dependencies [4186eecf05]
- Updated dependencies [8a59855fcf]
- Updated dependencies [5cee21468e]
- Updated dependencies [aaefe865a7]
- Updated dependencies [f556518fa1]
- Updated dependencies [ead7c7bef2]
- Updated dependencies [61128364d6]
  - @rocket.chat/model-typings@0.1.0-rc.0

## 0.0.13

### Patch Changes

- @rocket.chat/model-typings@0.0.13

## 0.0.12

### Patch Changes

- @rocket.chat/model-typings@0.0.12

## 0.0.11

### Patch Changes

- Updated dependencies [92d25b9c7a]
  - @rocket.chat/model-typings@0.0.11

## 0.0.10

### Patch Changes

- Updated dependencies [8a7d5d3898]
  - @rocket.chat/model-typings@0.0.10

## 0.0.9

### Patch Changes

- @rocket.chat/model-typings@0.0.9

## 0.0.8

### Patch Changes

- @rocket.chat/model-typings@0.0.8

## 0.0.7

### Patch Changes

- @rocket.chat/model-typings@0.0.7

## 0.0.6

### Patch Changes

- Updated dependencies [7832a40a6d]
- Updated dependencies [b837cb9f2a]
- Updated dependencies [ee5993625b]
- Updated dependencies [9da856cc67]
- Updated dependencies [0f0b8e17bf]
- Updated dependencies [c31f93ed96]
- Updated dependencies [b837cb9f2a]
- Updated dependencies [916c0dcaf2]
- Updated dependencies [94477bd9f8]
- Updated dependencies [16dca466ea]
  - @rocket.chat/model-typings@0.0.6

## 0.0.6-rc.10

### Patch Changes

- @rocket.chat/model-typings@0.0.6-rc.10

## 0.0.6-rc.9

### Patch Changes

- @rocket.chat/model-typings@0.0.6-rc.9

## 0.0.6-rc.8

### Patch Changes

- @rocket.chat/model-typings@0.0.6-rc.8

## 0.0.6-rc.7

### Patch Changes

- @rocket.chat/model-typings@0.0.6-rc.7

## 0.0.6-rc.6

### Patch Changes

- @rocket.chat/model-typings@0.0.6-rc.6

## 0.0.6-rc.5

### Patch Changes

- @rocket.chat/model-typings@0.0.6-rc.5

## 0.0.6-rc.4

### Patch Changes

- @rocket.chat/model-typings@0.0.6-rc.4

## 0.0.6-rc.3

### Patch Changes

- @rocket.chat/model-typings@0.0.6-rc.3

## 0.0.6-rc.2

### Patch Changes

- @rocket.chat/model-typings@0.0.6-rc.2

## 0.0.6-rc.1

### Patch Changes

- @rocket.chat/model-typings@0.0.6-rc.1

## 0.0.5

### Patch Changes

- @rocket.chat/model-typings@0.0.5

## 0.0.4

## 0.0.3-rc.0

### Patch Changes

- Updated dependencies [7832a40a6d]
- Updated dependencies [b837cb9f2a]
- Updated dependencies [ee5993625b]
- Updated dependencies [9da856cc67]
- Updated dependencies [0f0b8e17bf]
- Updated dependencies [c31f93ed96]
- Updated dependencies [b837cb9f2a]
- Updated dependencies [916c0dcaf2]
- Updated dependencies [94477bd9f8]
- Updated dependencies [16dca466ea]
  - @rocket.chat/model-typings@0.0.3-rc.0

## 0.0.2

### Patch Changes

- Updated dependencies []:
  - @rocket.chat/model-typings@0.0.2

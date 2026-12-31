# @rocket.chat/xmpp-server

## 0.3.0-rc.0

### Minor Changes

- ([#44305](https://github.com/RocketChat/Rocket.Chat/pull/44305)) Adds typing indicators to native XMPP federation, as XEP-0085 chat states. Rocket.Chat users and XMPP users now see each other typing in DMs, in the XMPP rooms the workspace hosts, and in rooms on remote XMPP servers. An indicator clears when the message arrives, when the user stops typing, or after 30 seconds without a new chat state. A contact who replies without chat states stops receiving them until their client sends one. Rocket.Chat users advertise chat states through service discovery and the entity capabilities on their presence, so that XMPP clients which check, such as Gajim, send theirs. The new **Exchange Typing Indicators** setting under **Administration → Settings → Federation → XMPP Server (Native)**, on by default, turns them off for the whole workspace in both directions; users cannot turn them off one by one.

### Patch Changes

- ([#44493](https://github.com/RocketChat/Rocket.Chat/pull/44493)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.9, `i18next` to 26.4.7, `react-i18next` to 17.0.21, `zod` to 4.6.7, `cookie` to 2.0.2, `ws` to 8.23.2, `hono` to 4.13.26 and `@hono/node-server` to 2.1.11, `sanitize-html` to 2.18.2, `sharp` to 0.35.6, `isolated-vm` to 7.0.3, `react-virtuoso` to 4.18.26, `@livekit/components-react` to 2.9.26 and `google-libphonenumber` to 3.2.49, plus build and test tooling (Storybook 10.6.10, Babel 7.29.19, Vite 8.2.6, turbo 2.11.14, and the `@types/*` packages). The local `zod` and `cookie` patches are carried over to the new versions. Also bumps `dompurify` to 3.5.1, which fixes the `SAFE_FOR_TEMPLATES` bypass GHSA-hrxw-jjj6-2g2j; Rocket.Chat does not use that option. No behavior changes are expected.

- ([#43829](https://github.com/RocketChat/Rocket.Chat/pull/43829)) Removes an XMPP occupant from a hosted room once they can no longer be reached: when a message to them comes back with a delivery error such as `recipient-unavailable` or `service-unavailable`, when they answer the room's presence with an error, or when their server cannot be connected to. The other occupants stop seeing them in the room. A connection that only closes because it was idle removes no one, and the occupant can join again.

- ([#43871](https://github.com/RocketChat/Rocket.Chat/pull/43871)) Removes an XMPP occupant from a hosted room when a Rocket.Chat member joins under the same name, and tells them they were removed, instead of letting the member silently take their place. They stay a member of the room and can join again under another nick.

- ([#43942](https://github.com/RocketChat/Rocket.Chat/pull/43942)) Fixes XMPP invitations that let a user on any accepted XMPP server add a local user to a room the workspace hosts, including a private group nobody added them to or one they were banned from, which also lifted the ban. An invitation naming a room on the workspace's own XMPP domains is now ignored, so only Rocket.Chat decides who joins the rooms it hosts. Invitations into rooms on other XMPP servers work as before.

- ([#43307](https://github.com/RocketChat/Rocket.Chat/pull/43307)) Fixes how XMPP federation addresses local users. A user whose username holds a character an XMPP address cannot carry, such as `'`, `@` or a space, now sends from and is reached at their escaped address, as XEP-0106 defines. A user whose username looks like an XMPP address, as when a SAML or LDAP sync copies an email address into it, is no longer taken for an XMPP account. They can be added to any room, even with the XMPP server disabled, and can open DMs with XMPP users and join the rooms the workspace hosts. An XMPP account named like such a user is refused from the rooms the workspace hosts, so it can no longer join a private room through their membership, or remove them from a room by leaving it. A remote server can no longer address a remote user as if they were a local user, which let it store a DM between two remote users. A local user whose username has upper case is now reached when a remote server lowercases their address, as Openfire does. An XMPP address typed or received with upper case now names the same remote user, instead of creating a second one with its own DM.

- ([#43946](https://github.com/RocketChat/Rocket.Chat/pull/43946)) Fixes the XMPP service running out of memory and stopping when a remote server floods it during server-to-server negotiation. Any host that could reach the server-to-server port could trigger this without an account, by claiming a domain it controls that the Domain Allow List accepts. With the list empty, which is the default, every domain is accepted. An outbound connection now holds at most 4 negotiation elements that were not asked for while it negotiates, and none once authenticated. One more closes it with `policy-violation`, and a domain verification closed this way fails. At most 64 domain verifications now run at once; a request past that fails without connecting to the claimed domain.

- ([#43300](https://github.com/RocketChat/Rocket.Chat/pull/43300)) Fixes four problems in the native XMPP server's startup, connections, shutdown and settings. The server now starts when the license arrives while the XMPP service is still starting; before, it could stay down until the service restarted. A remote server whose XML declaration arrives in more than one piece no longer has its connection closed as malformed. A processing instruction whose name starts with `xml`, such as `<?xml-stylesheet?>`, is now refused rather than taken for the declaration. Messages already sent to remote servers are now delivered when the service stops instead of being lost. Changes to the Domain Allow List now take effect at once, without restarting the service. This restarts the listener and drops every open server-to-server connection, unless only the order, letter case or repetition of the entries changed.

- <details><summary>Updated dependencies [066790ffb8e5bef4b5d04280411056a52c3af1f9, 6c5a39f8653ab7103b67b890b119199697a84cb7, 5ce096236dc797e68367d426f381c7ed44a64d5d, 2827cd1eaffbb599345eb6c86221e23426aa9feb, 746fc6fe81a3e3654fac431b15871b41ce9b179c, 58815c925c28e14d63c570151e12472053ac8339, 65872262bb2e868a9bdfe522d01e6774b4cca308, 10f0d269e6706274a21650d21cddbaad822c44b6, 245ac5d154089859e2b1e890b10e2a07a3e007ff, 0d2f4e862843560b353490231c33fe800e1cd711, fbac094870e9b11e2806a7354b0496870a04260a, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, b29f22ee7706e1296f86cd064bcc31098893d44d, ba1d9c409e0cdbcf538b7cc58ccf973ea3b0bbf9, 21c641fc23169830ff923a19268b1d896208a46d, 4d7af265bca4f32696003fce30f361e85ddc84c0]:</summary>
  - @rocket.chat/core-typings@9.2.0-rc.0
  - @rocket.chat/models@3.2.0-rc.0
  - @rocket.chat/core-services@1.2.0-rc.0

  </details>

## 0.2.2

### Patch Changes

- ([#44723](https://github.com/RocketChat/Rocket.Chat/pull/44723) by [@dionisio-bot](https://github.com/dionisio-bot)) Fixes XMPP invitations that let a user on any accepted XMPP server add a local user to a room the workspace hosts, including a private group nobody added them to or one they were banned from, which also lifted the ban. An invitation naming a room on the workspace's own XMPP domains is now ignored, so only Rocket.Chat decides who joins the rooms it hosts. Invitations into rooms on other XMPP servers work as before.

- ([#44721](https://github.com/RocketChat/Rocket.Chat/pull/44721) by [@dionisio-bot](https://github.com/dionisio-bot)) Fixes the XMPP service running out of memory and stopping when a remote server floods it during server-to-server negotiation. Any host that could reach the server-to-server port could trigger this without an account, by claiming a domain it controls that the Domain Allow List accepts. With the list empty, which is the default, every domain is accepted. An outbound connection now holds at most 4 negotiation elements that were not asked for while it negotiates, and none once authenticated. One more closes it with `policy-violation`, and a domain verification closed this way fails. At most 64 domain verifications now run at once; a request past that fails without connecting to the claimed domain.

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@9.1.2

  </details>

## 0.2.1

### Patch Changes

- <details><summary>Updated dependencies [9a6c98b451d84dd15d9cf7b628641b7bbb5924d1, 9971f492da4960edce747fa9feb07c7fc332dbac, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 1cb836204af9f9e59b64db1dba9df53836e927a0, 46cba6391140d334aecbe764a0fc3341feb27ce9, 17b9f5a0a07f83c42e4b198c38a6bf2fc9d5589e, e6ba4ca30f3b4352101f0aa35960c1d106363a55, 25a232e58bd49fa2cbad86f13a8e935c0a703170, fe0c8f942f64643988f6f0a089c4402fcdb5a55b, c5122522318b69d930199043b89ce2aadcbf51ae, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/models@3.1.0
  - @rocket.chat/emitter@0.34.0
  - @rocket.chat/core-services@1.1.0
  - @rocket.chat/core-typings@9.1.0
  - @rocket.chat/logger@1.0.3

  </details>

## 0.2.1-rc.0

### Patch Changes

- <details><summary>Updated dependencies [9a6c98b451d84dd15d9cf7b628641b7bbb5924d1, 9971f492da4960edce747fa9feb07c7fc332dbac, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 68c51e1a876bd00a7588d45014b682d9a154d722, 1cb836204af9f9e59b64db1dba9df53836e927a0, 46cba6391140d334aecbe764a0fc3341feb27ce9, 17b9f5a0a07f83c42e4b198c38a6bf2fc9d5589e, 25a232e58bd49fa2cbad86f13a8e935c0a703170, fe0c8f942f64643988f6f0a089c4402fcdb5a55b, c5122522318b69d930199043b89ce2aadcbf51ae, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/models@3.1.0-rc.0
  - @rocket.chat/emitter@0.34.0-rc.0
  - @rocket.chat/core-services@1.1.0-rc.0
  - @rocket.chat/core-typings@9.1.0-rc.0
  - @rocket.chat/logger@1.0.3-rc.0

  </details>

## 0.2.0

### Minor Changes

- ([#42501](https://github.com/RocketChat/Rocket.Chat/pull/42501)) Adds a native XMPP server (Enterprise, federation module) that federates directly with other XMPP servers over server-to-server connections. Rocket.Chat users can message any XMPP address, exchange presence with remote contacts, and join rooms on remote servers; remote XMPP users can join dedicated XMPP rooms hosted by Rocket.Chat. It runs as the `xmpp-server-service` microservice and is configured under **Administration → Settings → Federation → XMPP Server (Native)**.

### Patch Changes

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 687d88ff58975ac7d21ec059a0d151dcb75d8bd6, dd082311778ac467d36a72589bc675f1ab2b2cbe, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 857482ad1e0c6330fb57f96db40d2b08676bbf7e, 575d467b826f8057995e4cabad4c8369cfd45409, 575d467b826f8057995e4cabad4c8369cfd45409, 203d5ff96b613a12f85d9e59c57b4d177a4858c0, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 3dcddc61941c7896bc750220220cc7d5b72b9b46, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 4c152661022d34bfbe9bf78811eac286a31c47a5, eaf5cedcce9f8e800415b4c49bce242f661462ea, 1df95ff2d31f1e077084596f0024c3e2c53ca1df, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, 40243c4ba0ed19120a571d37883aec203af1b747, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, eb808dd70cfbd41a127d8655c62a21c4658fd2c0, bff76c34b21caddbc316d69b62fac858a73d7164, 857482ad1e0c6330fb57f96db40d2b08676bbf7e, a39b03fe5c248079365162e31994e1dece63e7c2]:</summary>
  - @rocket.chat/core-typings@9.0.0
  - @rocket.chat/core-services@1.0.0
  - @rocket.chat/models@3.0.0
  - @rocket.chat/emitter@0.33.1
  - @rocket.chat/logger@1.0.2

  </details>

## 0.2.0-rc.0

### Minor Changes

- ([#42501](https://github.com/RocketChat/Rocket.Chat/pull/42501)) Adds a native XMPP server (Enterprise, federation module) that federates directly with other XMPP servers over server-to-server connections. Rocket.Chat users can message any XMPP address, exchange presence with remote contacts, and join rooms on remote servers; remote XMPP users can join dedicated XMPP rooms hosted by Rocket.Chat. It runs as the `xmpp-server-service` microservice and is configured under **Administration → Settings → Federation → XMPP Server (Native)**.

### Patch Changes

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, dd082311778ac467d36a72589bc675f1ab2b2cbe, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 857482ad1e0c6330fb57f96db40d2b08676bbf7e, 575d467b826f8057995e4cabad4c8369cfd45409, 575d467b826f8057995e4cabad4c8369cfd45409, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, eaf5cedcce9f8e800415b4c49bce242f661462ea, 1df95ff2d31f1e077084596f0024c3e2c53ca1df, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, 40243c4ba0ed19120a571d37883aec203af1b747, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, eb808dd70cfbd41a127d8655c62a21c4658fd2c0, 857482ad1e0c6330fb57f96db40d2b08676bbf7e, a39b03fe5c248079365162e31994e1dece63e7c2]:</summary>
  - @rocket.chat/core-typings@9.0.0-rc.0
  - @rocket.chat/core-services@1.0.0-rc.0
  - @rocket.chat/models@3.0.0-rc.0
  - @rocket.chat/emitter@0.33.1-rc.0
  - @rocket.chat/random@1.2.4
  - @rocket.chat/logger@1.0.2-rc.0

  </details>

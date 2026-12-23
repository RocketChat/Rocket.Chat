# @rocket.chat/media-calls

## 1.1.1-rc.0

### Patch Changes

- <details><summary>Updated dependencies [066790ffb8e5bef4b5d04280411056a52c3af1f9, 6c5a39f8653ab7103b67b890b119199697a84cb7, 5ce096236dc797e68367d426f381c7ed44a64d5d, 2827cd1eaffbb599345eb6c86221e23426aa9feb, 746fc6fe81a3e3654fac431b15871b41ce9b179c, 58815c925c28e14d63c570151e12472053ac8339, 65872262bb2e868a9bdfe522d01e6774b4cca308, 10f0d269e6706274a21650d21cddbaad822c44b6, 245ac5d154089859e2b1e890b10e2a07a3e007ff, 0d2f4e862843560b353490231c33fe800e1cd711, fbac094870e9b11e2806a7354b0496870a04260a, 0d6c22891657b5d13b08ebe2aef768c3b274fa0f, b29f22ee7706e1296f86cd064bcc31098893d44d, ba1d9c409e0cdbcf538b7cc58ccf973ea3b0bbf9, 21c641fc23169830ff923a19268b1d896208a46d, 4d7af265bca4f32696003fce30f361e85ddc84c0]:</summary>
  - @rocket.chat/core-typings@9.2.0-rc.0
  - @rocket.chat/models@3.2.0-rc.0

  </details>

## 1.1.0

### Minor Changes

- ([#41943](https://github.com/RocketChat/Rocket.Chat/pull/41943)) Adds a server-to-server Outlook integration: administrators configure one Exchange connection, through Microsoft Graph or on-premises EWS, instead of each user signing in from the desktop app. Calendars sync on the server and reach web, mobile and desktop alike, with contact sync following on the same connection.

### Patch Changes

- <details><summary>Updated dependencies [9a6c98b451d84dd15d9cf7b628641b7bbb5924d1, 9971f492da4960edce747fa9feb07c7fc332dbac, 1cb836204af9f9e59b64db1dba9df53836e927a0, 46cba6391140d334aecbe764a0fc3341feb27ce9, 17b9f5a0a07f83c42e4b198c38a6bf2fc9d5589e, be88a0ba4a3a72f9a606f054d5c2d051650140ee, e6ba4ca30f3b4352101f0aa35960c1d106363a55, 25a232e58bd49fa2cbad86f13a8e935c0a703170, fe0c8f942f64643988f6f0a089c4402fcdb5a55b, c5122522318b69d930199043b89ce2aadcbf51ae, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/models@3.1.0
  - @rocket.chat/emitter@0.34.0
  - @rocket.chat/core-typings@9.1.0
  - @rocket.chat/media-signaling@1.5.0
  - @rocket.chat/logger@1.0.3

  </details>

## 1.1.0-rc.0

### Minor Changes

- ([#41943](https://github.com/RocketChat/Rocket.Chat/pull/41943)) Adds a server-to-server Outlook integration: administrators configure one Exchange connection, through Microsoft Graph or on-premises EWS, instead of each user signing in from the desktop app. Calendars sync on the server and reach web, mobile and desktop alike, with contact sync following on the same connection.

### Patch Changes

- <details><summary>Updated dependencies [9a6c98b451d84dd15d9cf7b628641b7bbb5924d1, 9971f492da4960edce747fa9feb07c7fc332dbac, 1cb836204af9f9e59b64db1dba9df53836e927a0, 46cba6391140d334aecbe764a0fc3341feb27ce9, 17b9f5a0a07f83c42e4b198c38a6bf2fc9d5589e, be88a0ba4a3a72f9a606f054d5c2d051650140ee, 25a232e58bd49fa2cbad86f13a8e935c0a703170, fe0c8f942f64643988f6f0a089c4402fcdb5a55b, c5122522318b69d930199043b89ce2aadcbf51ae, 42f9f7efa463480e5168ff054a66f9c086bbf809, 42f9f7efa463480e5168ff054a66f9c086bbf809]:</summary>
  - @rocket.chat/models@3.1.0-rc.0
  - @rocket.chat/emitter@0.34.0-rc.0
  - @rocket.chat/core-typings@9.1.0-rc.0
  - @rocket.chat/media-signaling@1.5.0-rc.0
  - @rocket.chat/logger@1.0.3-rc.0

  </details>

## 1.0.0

### Major Changes

- ([#42568](https://github.com/RocketChat/Rocket.Chat/pull/42568)) Renames the user `freeSwitchExtension` attribute to `sipExtension`, since the VoIP extension is no longer tied to FreeSWITCH and works with any SIP router. Existing users are migrated automatically on upgrade. REST API integrations must switch to the new name: the `users.create` and `users.update` parameters, the `users.info` query parameter, and the `sipExtension` field returned on user objects.

### Minor Changes

- ([#42744](https://github.com/RocketChat/Rocket.Chat/pull/42744)) Adds a private **TURN servers** setting for voice calls. TURN servers and their credentials configured there are only handed to users on a call, instead of being readable by anyone through the public ICE servers setting. Each server can use fixed credentials or a shared secret, in which case the workspace issues each user time-limited credentials for every call and the secret never leaves the server (TURN REST API, as supported by coturn's `use-auth-secret`).

### Patch Changes

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 687d88ff58975ac7d21ec059a0d151dcb75d8bd6, dd082311778ac467d36a72589bc675f1ab2b2cbe, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 3dcddc61941c7896bc750220220cc7d5b72b9b46, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, 4c152661022d34bfbe9bf78811eac286a31c47a5, bb69cb6c2e190cc3dffe33c3970f0e7c706d24a1, eaf5cedcce9f8e800415b4c49bce242f661462ea, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, 40243c4ba0ed19120a571d37883aec203af1b747, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, eb808dd70cfbd41a127d8655c62a21c4658fd2c0, bff76c34b21caddbc316d69b62fac858a73d7164, c3e4da2025942803ddcf19f5298fe707e37bf9c4, a39b03fe5c248079365162e31994e1dece63e7c2]:</summary>
  - @rocket.chat/core-typings@9.0.0
  - @rocket.chat/models@3.0.0
  - @rocket.chat/emitter@0.33.1
  - @rocket.chat/media-signaling@1.4.0
  - @rocket.chat/logger@1.0.2

  </details>

## 1.0.0-rc.0

### Major Changes

- ([#42568](https://github.com/RocketChat/Rocket.Chat/pull/42568)) Renames the user `freeSwitchExtension` attribute to `sipExtension`, since the VoIP extension is no longer tied to FreeSWITCH and works with any SIP router. Existing users are migrated automatically on upgrade. REST API integrations must switch to the new name: the `users.create` and `users.update` parameters, the `users.info` query parameter, and the `sipExtension` field returned on user objects.

### Minor Changes

- ([#42744](https://github.com/RocketChat/Rocket.Chat/pull/42744)) Adds a private **TURN servers** setting for voice calls. TURN servers and their credentials configured there are only handed to users on a call, instead of being readable by anyone through the public ICE servers setting. Each server can use fixed credentials or a shared secret, in which case the workspace issues each user time-limited credentials for every call and the secret never leaves the server (TURN REST API, as supported by coturn's `use-auth-secret`).

### Patch Changes

- <details><summary>Updated dependencies [4f350b4ffb76024d9bf44c02f3322c8f9071f1cf, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, 1034e1f85d8e82788ca9590a185370aaf6efc4fb, dd082311778ac467d36a72589bc675f1ab2b2cbe, 6bb0d3bca9b5da401050697d51bc99e89871bbb7, 6be3614cd2660ab4024635802fdf9cd7dd7b502f, 588311c49bfce08e7106e7c0bb32741334fa5321, 10b4e00e08951ace8f9c27d83fc0c48be010bdc7, 5e82e67eaa4c998870d3eb0597f485b30c244f02, a9b2bb76d88e4d2743e0817b15e6447e7c9c46eb, cdd948cb67ecf282f6cc8f411615c3de0db0b9f1, 6b3ec3e667c99015e381a4e8ea43146accb5f7f7, a11ffff8acb74fd016e9ddb972da6eebda0c3e5e, bb69cb6c2e190cc3dffe33c3970f0e7c706d24a1, eaf5cedcce9f8e800415b4c49bce242f661462ea, f3fa7abd6b9d311f76619d0fe27793ac68f6d208, 40243c4ba0ed19120a571d37883aec203af1b747, daa677895dad92d6aab1e84a09f190efd2755ef9, 642d9e528a8572208e2f0bb51f45ea78400bcea3, bd92e8abc5a8f0161f3de5308979a0f88d09f351, 39a6e6e1397e1e89bc631fe4ab1cc10fa93b59e8, eb808dd70cfbd41a127d8655c62a21c4658fd2c0, c3e4da2025942803ddcf19f5298fe707e37bf9c4, a39b03fe5c248079365162e31994e1dece63e7c2]:</summary>
  - @rocket.chat/core-typings@9.0.0-rc.0
  - @rocket.chat/models@3.0.0-rc.0
  - @rocket.chat/emitter@0.33.1-rc.0
  - @rocket.chat/media-signaling@1.4.0-rc.0
  - @rocket.chat/logger@1.0.2-rc.0

  </details>

## 0.7.0

### Minor Changes

- ([#41964](https://github.com/RocketChat/Rocket.Chat/pull/41964)) Improves the logic of when the Busy Tone should be played after a call ends

- ([#40484](https://github.com/RocketChat/Rocket.Chat/pull/40484) by [@aleksandernsilva](https://github.com/aleksandernsilva)) Adds name and avatar resolution for external voice calls

- ([#41681](https://github.com/RocketChat/Rocket.Chat/pull/41681)) Adds media call lifecycle events to the Apps-Engine: an app implementing the new `IMediaCallHandler` interface can now observe calls starting, being answered and ending, and can block a call or change the features it was requested with before it is created

- ([#40500](https://github.com/RocketChat/Rocket.Chat/pull/40500)) Started storing SIP Call Id on the media calls model
  Added an endpoint to retrieve media calls data

### Patch Changes

- ([#41681](https://github.com/RocketChat/Rocket.Chat/pull/41681)) Fixes the `createdBy` of a voice call being stored with no contact information on it: every call that was not created by a transfer ended up with a `createdBy` carrying only the requester's id, while the caller and callee carried their username and display name. This also affected the `transferredBy` reported to clients.

- <details><summary>Updated dependencies [3e51ba30e3d48a418adb3bfa1bd41fa69cf636e9, 75e5b937aab6f6884df522af9e4aee2b6463fdfd, e7fd972c86b04b8cf80e7be8ec825f176939203b, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 7d7a5c403e175df889afe303c34b9154c4ad6d70, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 6b7ce0cc0f32cda7a78b91effaff5fc02aab4340, 37faaa89ad1b4b721d6054e40a91327bd8140525, 4964afe2dd4301ae02ba0299231fc946920837b9]:</summary>
  - @rocket.chat/media-signaling@1.3.0
  - @rocket.chat/models@2.6.0
  - @rocket.chat/core-typings@8.9.0

  </details>

## 0.7.0-rc.0

### Minor Changes

- ([#41964](https://github.com/RocketChat/Rocket.Chat/pull/41964)) Improves the logic of when the Busy Tone should be played after a call ends

- ([#40484](https://github.com/RocketChat/Rocket.Chat/pull/40484) by [@aleksandernsilva](https://github.com/aleksandernsilva)) Adds name and avatar resolution for external voice calls

- ([#41681](https://github.com/RocketChat/Rocket.Chat/pull/41681)) Adds media call lifecycle events to the Apps-Engine: an app implementing the new `IMediaCallHandler` interface can now observe calls starting, being answered and ending, and can block a call or change the features it was requested with before it is created

- ([#40500](https://github.com/RocketChat/Rocket.Chat/pull/40500)) Started storing SIP Call Id on the media calls model
  Added an endpoint to retrieve media calls data

### Patch Changes

- ([#41681](https://github.com/RocketChat/Rocket.Chat/pull/41681)) Fixes the `createdBy` of a voice call being stored with no contact information on it: every call that was not created by a transfer ended up with a `createdBy` carrying only the requester's id, while the caller and callee carried their username and display name. This also affected the `transferredBy` reported to clients.

- <details><summary>Updated dependencies [3e51ba30e3d48a418adb3bfa1bd41fa69cf636e9, 75e5b937aab6f6884df522af9e4aee2b6463fdfd, e7fd972c86b04b8cf80e7be8ec825f176939203b, 17dfc71b4ad7294655e7fab9043cddbea23cb071, 71add68eca423511c0189f2f541b5a2c46a5e7a0, 53b519cc692587a63beaeb780e28d368ed70e94c, 7d7a5c403e175df889afe303c34b9154c4ad6d70, bab7af7e18ea2e70e2b3211904a4adfc6ae33e7c, 6b7ce0cc0f32cda7a78b91effaff5fc02aab4340, 37faaa89ad1b4b721d6054e40a91327bd8140525, 4964afe2dd4301ae02ba0299231fc946920837b9]:</summary>
  - @rocket.chat/media-signaling@1.3.0-rc.0
  - @rocket.chat/models@2.6.0-rc.0
  - @rocket.chat/core-typings@8.9.0-rc.0

  </details>

## 0.6.0

### Minor Changes

- ([#40560](https://github.com/RocketChat/Rocket.Chat/pull/40560) by [@aleksandernsilva](https://github.com/aleksandernsilva)) Adds support for call diversion handling in voice calls

### Patch Changes

- <details><summary>Updated dependencies [4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, 7b7f88ffa061d72db8297e9e62d72c3ab94603ab, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 5deefe2766132f13118f38dc42cf1c9895208961, 8984df841e1ecc46198e073982adabc1f069c352, a9f3e6cd3f31eac17bec626287fcf815d802e9b9, 742009a09148e33d141f50691cdec0f7e9818535]:</summary>
  - @rocket.chat/core-typings@8.8.0
  - @rocket.chat/models@2.5.0
  - @rocket.chat/media-signaling@1.2.0

  </details>

## 0.6.0-rc.0

### Minor Changes

- ([#40560](https://github.com/RocketChat/Rocket.Chat/pull/40560) by [@aleksandernsilva](https://github.com/aleksandernsilva)) Adds support for call diversion handling in voice calls

### Patch Changes

- <details><summary>Updated dependencies [4947601bbf042cd1b2385f8f5dda438e608faea7, 0869925e52ca61a440a01a6646935b89af8c7aae, 7b7f88ffa061d72db8297e9e62d72c3ab94603ab, b89a8d411ef65f6931a5fd1cd057740bc00cd9ba, 5deefe2766132f13118f38dc42cf1c9895208961, 8984df841e1ecc46198e073982adabc1f069c352, a9f3e6cd3f31eac17bec626287fcf815d802e9b9, 742009a09148e33d141f50691cdec0f7e9818535]:</summary>
  - @rocket.chat/core-typings@8.8.0-rc.0
  - @rocket.chat/models@2.5.0-rc.0
  - @rocket.chat/media-signaling@1.2.0-rc.0
  - @rocket.chat/emitter@0.33.0

  </details>

## 0.5.2

### Patch Changes

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 8d8cd01d0a4e6872ed543320c966efd52140e884, ffe1b646226eeeda5a4d4697c831e568ec1eec64, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, 719e3db9734708e812ceb33483ffaa2e064b4d59, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17, 1cc7bbdef9330899a8207d3d55130f48321d68f1]:</summary>
  - @rocket.chat/core-typings@8.7.0
  - @rocket.chat/models@2.4.0

  </details>

## 0.5.2-rc.0

### Patch Changes

- <details><summary>Updated dependencies [c7aff48a40a9a78924cbf27fd38930c536ee11e5, 5f92f9a27dca70d506d919351612bd32dc04241a, 13b4a7b2dc203959b77b3b0c5f154d3e34fe2058, 4b34bd62f2ac8d51efd2f48caea7092e87f30ce7, 1bf84cbe288df03fc622fbddbc0e434bda291c2f, 8d8cd01d0a4e6872ed543320c966efd52140e884, ffe1b646226eeeda5a4d4697c831e568ec1eec64, 3cd7db677a72521439b564dca7a4ca6d6c3a1c07, 719e3db9734708e812ceb33483ffaa2e064b4d59, 615ae2bf74bba0402e0151d9c0b8e4f8dd04cb17, 1cc7bbdef9330899a8207d3d55130f48321d68f1]:</summary>
  - @rocket.chat/core-typings@8.7.0-rc.0
  - @rocket.chat/models@2.4.0-rc.0

  </details>

## 0.5.1

### Patch Changes

- <details><summary>Updated dependencies [73e12e1707baea845395e0582892f65456598672, ebc9c17b6ba63ee754320eadfba20c024c53c18f, 7380c44c751eff9ee624d80bf26370411ffed78b, 6bd9182ae1d914a55e70866db43e8d2038f7be28, 6fa5378a940cbc809800b3c7d7c0639810bb0ab8, f63b965f82b0ddc590c633706f7c31c8c5251b53, 5d5edd8520ddb424bd336e3ec802c1f4a4e7d1ce]:</summary>
  - @rocket.chat/models@2.3.1
  - @rocket.chat/media-signaling@1.1.0
  - @rocket.chat/core-typings@8.6.0

  </details>

## 0.5.1-rc.0

### Patch Changes

- <details><summary>Updated dependencies [73e12e1707baea845395e0582892f65456598672, ebc9c17b6ba63ee754320eadfba20c024c53c18f, 7380c44c751eff9ee624d80bf26370411ffed78b, 6bd9182ae1d914a55e70866db43e8d2038f7be28, f63b965f82b0ddc590c633706f7c31c8c5251b53]:</summary>
  - @rocket.chat/models@2.3.1-rc.0
  - @rocket.chat/media-signaling@1.1.0-rc.0
  - @rocket.chat/core-typings@8.6.0-rc.0

  </details>

## 0.5.0

### Minor Changes

- ([#40197](https://github.com/RocketChat/Rocket.Chat/pull/40197)) Fixes a server error when Drachtio connection is lost while a SIP call is active

### Patch Changes

- <details><summary>Updated dependencies [f7d47dd3517ec14ca2ec5c3c95fcdf9e1e2fb8b0, b6b04aadfcc8558f888b334e37c46a77e5816237, 4704bf81ca370f120af32185a7c55407a26f8514, 12897e25d0dc25b7373f5264d38f38a5a7444257, e45585b70a3a7b75434c88e4b2ea9af0a0764a76]:</summary>
  - @rocket.chat/models@2.3.0
  - @rocket.chat/core-typings@8.5.0

  </details>

## 0.5.0-rc.0

### Minor Changes

- ([#40197](https://github.com/RocketChat/Rocket.Chat/pull/40197)) Fixes a server error when Drachtio connection is lost while a SIP call is active

### Patch Changes

- <details><summary>Updated dependencies [f7d47dd3517ec14ca2ec5c3c95fcdf9e1e2fb8b0, ae9f740d6af20557eac61b4af902c868b4132b49, b6b04aadfcc8558f888b334e37c46a77e5816237, 4704bf81ca370f120af32185a7c55407a26f8514, 12897e25d0dc25b7373f5264d38f38a5a7444257, e45585b70a3a7b75434c88e4b2ea9af0a0764a76]:</summary>
  - @rocket.chat/models@2.3.0-rc.0
  - @rocket.chat/core-typings@8.5.0-rc.0

  </details>

## 0.4.0

### Minor Changes

- ([#40141](https://github.com/RocketChat/Rocket.Chat/pull/40141)) Adds a new REST endpoint to accept or reject media calls without an active media session

- ([#40093](https://github.com/RocketChat/Rocket.Chat/pull/40093)) Adds new API endpoints to load the user's current voice call state from the server

### Patch Changes

- <details><summary>Updated dependencies [2632182e429d337325fe3b1e28ea52ab12d99591, 21cd54f87de5837fe6c999a44bd15be34b9fe905, 278b84f78360e53792a2e5d7620615039a0e15e9, 12c44d2db65af9f90c741da621164f5738fc19f5, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 9713af36f5c0d673f2d2093015f322341706bab0, f3fa3ee2f2e53b777de9abd466f1b76a1ec1b96c, c544b805d1c03f8eae9d061cd48838206207a7c9, 8c0e16ca29b393cfa50b425520db48ba5a74f678, f4dfb8ddc2049692371aeb084110b5768151b5df]:</summary>
  - @rocket.chat/media-signaling@1.0.0
  - @rocket.chat/models@2.2.0
  - @rocket.chat/core-typings@8.4.0

  </details>

## 0.4.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.4.0-rc.2
  - @rocket.chat/models@2.2.0-rc.2

  </details>

## 0.4.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies [2632182e429d337325fe3b1e28ea52ab12d99591]:</summary>
  - @rocket.chat/media-signaling@1.0.0-rc.1
  - @rocket.chat/core-typings@8.4.0-rc.1
  - @rocket.chat/models@2.2.0-rc.1

  </details>

## 0.3.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.2
  - @rocket.chat/models@2.1.4

  </details>

## 0.3.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.1
  - @rocket.chat/models@2.1.3

  </details>

## 0.4.0-rc.0

### Minor Changes

- ([#40141](https://github.com/RocketChat/Rocket.Chat/pull/40141)) Adds a new REST endpoint to accept or reject media calls without an active media session

- ([#40093](https://github.com/RocketChat/Rocket.Chat/pull/40093)) Adds new API endpoints to load the user's current voice call state from the server

### Patch Changes

- <details><summary>Updated dependencies [21cd54f87de5837fe6c999a44bd15be34b9fe905, 278b84f78360e53792a2e5d7620615039a0e15e9, 12c44d2db65af9f90c741da621164f5738fc19f5, 24b3671fe61b8b09c6a1b5dc6401b503b3fb92a0, 9713af36f5c0d673f2d2093015f322341706bab0, f3fa3ee2f2e53b777de9abd466f1b76a1ec1b96c, c544b805d1c03f8eae9d061cd48838206207a7c9, 8c0e16ca29b393cfa50b425520db48ba5a74f678, f4dfb8ddc2049692371aeb084110b5768151b5df]:</summary>
  - @rocket.chat/models@2.2.0-rc.0
  - @rocket.chat/media-signaling@0.3.0-rc.0
  - @rocket.chat/core-typings@8.4.0-rc.0

  </details>

## 0.3.0

### Minor Changes

- ([#37922](https://github.com/RocketChat/Rocket.Chat/pull/37922)) Introduces native screen sharing for internal voice calls. This feature is currently in beta and can be disabled through admin settings.

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [602b20a8c570b895eb296ecfe39c9b7fcb12fabd, e2068892bf1ffc88b15ab71ad743cf84e5d31ed5, cd2fc208d351032c0b729755af4886665dca08b6, 539659af22bc19880eda047dfc0b152472ccb65c, 1741a20dd86c353755becfc706cd9ad63df09cfa, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, d83a1a9753464ee916845b3c88757bbcf76884a5, eae3fb3136bd0b48294c050a71b0a36d05ca02b0, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, c117492ad90d291a361eedc929506f557495caf7]:</summary>
  - @rocket.chat/models@2.1.2
  - @rocket.chat/media-signaling@0.2.0
  - @rocket.chat/core-typings@8.3.0
  - @rocket.chat/logger@1.0.1

  </details>

## 0.3.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.4
  - @rocket.chat/models@2.1.2-rc.4

  </details>

## 0.3.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.3
  - @rocket.chat/models@2.1.2-rc.3

  </details>

## 0.3.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.2
  - @rocket.chat/models@2.1.2-rc.2

  </details>

## 0.3.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.3.0-rc.1
  - @rocket.chat/models@2.1.2-rc.1

  </details>

## 0.3.0-rc.0

### Minor Changes

- ([#37922](https://github.com/RocketChat/Rocket.Chat/pull/37922)) Introduces native screen sharing for internal voice calls. This feature is currently in beta and can be disabled through admin settings.

### Patch Changes

- ([#38989](https://github.com/RocketChat/Rocket.Chat/pull/38989)) chore(eslint): Upgrades ESLint and its configuration

- <details><summary>Updated dependencies [602b20a8c570b895eb296ecfe39c9b7fcb12fabd, e2068892bf1ffc88b15ab71ad743cf84e5d31ed5, cd2fc208d351032c0b729755af4886665dca08b6, 539659af22bc19880eda047dfc0b152472ccb65c, 1741a20dd86c353755becfc706cd9ad63df09cfa, 78e37dc3deae4ff05f5e33f9134c7094fd6c1330, d83a1a9753464ee916845b3c88757bbcf76884a5, eae3fb3136bd0b48294c050a71b0a36d05ca02b0, 722df6f60bc86c51b204e28a39acb3dc8710bdeb, c117492ad90d291a361eedc929506f557495caf7]:</summary>
  - @rocket.chat/models@2.1.2-rc.0
  - @rocket.chat/media-signaling@0.2.0-rc.0
  - @rocket.chat/core-typings@8.3.0-rc.0
  - @rocket.chat/logger@1.0.1-rc.0

  </details>

## 0.2.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.1
  - @rocket.chat/models@2.1.1

  </details>

## 0.2.4

### Patch Changes

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34, 3b003e6b69c11b280d55bcc8db2f3e4ae7a4a573, 508b4a17d76dc1cd7d3a55bdba826216f51432e2, 123aebec2caa74b17d2b5dcbd2a2db2e687cf3ac]:</summary>
  - @rocket.chat/core-typings@8.2.0
  - @rocket.chat/models@2.1.0

  </details>

## 0.2.4-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.2
  - @rocket.chat/models@2.1.0-rc.2

  </details>

## 0.2.4-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.1
  - @rocket.chat/models@2.1.0-rc.1

  </details>

## 0.2.4-rc.0

### Patch Changes

- <details><summary>Updated dependencies [d3758a7d57ab602745369ef9d2ccdbf9271cf305, fbc4935dec220495201cf905017170d3cd1e275c, e57f15845e4df048dd2f08f11aa08215780a2c34, 3b003e6b69c11b280d55bcc8db2f3e4ae7a4a573, 508b4a17d76dc1cd7d3a55bdba826216f51432e2, 123aebec2caa74b17d2b5dcbd2a2db2e687cf3ac]:</summary>
  - @rocket.chat/core-typings@8.2.0-rc.0
  - @rocket.chat/models@2.1.0-rc.0

  </details>

## 0.2.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.1
  - @rocket.chat/models@2.0.3

  </details>

## 0.2.2

### Patch Changes

- <details><summary>Updated dependencies [f4fa393fccb6abefbe6fb6550563e8ca21fc792d, 6654c5b481f91bdcb03d68ee0f3a12d58201137e, 020dfbcab6a940ca2e03d802d0f6b54714a34aa2, 5fa150953b86ff36face25083ed49e8c97a8044d, 05c415b94cb91907de39a39c6d277579258f334e]:</summary>
  - @rocket.chat/models@2.0.2
  - @rocket.chat/core-typings@8.1.0

  </details>

## 0.2.2-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.1.0-rc.2
  - @rocket.chat/models@2.0.2-rc.2

  </details>

## 0.2.2-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/models@2.0.1-rc.1
  - @rocket.chat/core-typings@8.1.0-rc.1
  </details>

## 0.2.2-rc.0

### Patch Changes

- <details><summary>Updated dependencies [f4fa393fccb6abefbe6fb6550563e8ca21fc792d, 6654c5b481f91bdcb03d68ee0f3a12d58201137e, 020dfbcab6a940ca2e03d802d0f6b54714a34aa2, 5fa150953b86ff36face25083ed49e8c97a8044d, 05c415b94cb91907de39a39c6d277579258f334e]:</summary>
  - @rocket.chat/models@2.0.1-rc.0
  - @rocket.chat/core-typings@8.1.0-rc.0

  </details>

## 0.2.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
- @rocket.chat/core-typings@8.0.1
  - @rocket.chat/models@2.0.1
  </details>

## 0.2.0

### Minor Changes

- ([#36941](https://github.com/RocketChat/Rocket.Chat/pull/36941)) Makes Voice Calls enabled by default when available

### Patch Changes

- ([#37793](https://github.com/RocketChat/Rocket.Chat/pull/37793)) Fixes improper handling of errors when SIP integration is configured incorrectly

- <details><summary>Updated dependencies [176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, ac11ea05ffadeca978c794ff38d5199d9acb2c29, ddc935727e9a7275813006d9dcaa7fe866610844, 733c94b996204151f580de2dd7f3402124b70977, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, be80b724a636877294b5e5baa501d070941131dd, ec0f8b435dd12c218adffa8892737c7ced4debb8, ae1e2faaeb6f7a086f8affde4c8a81e55e2a0e04]:</summary>
  - @rocket.chat/core-typings@8.0.0
  - @rocket.chat/models@2.0.0
  - @rocket.chat/media-signaling@0.1.1
  - @rocket.chat/logger@1.0.0

  </details>

## 0.2.0-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.5
  - @rocket.chat/models@2.0.0-rc.5

  </details>

## 0.2.0-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.4
  - @rocket.chat/models@2.0.0-rc.4

  </details>

## 0.2.0-rc.3

### Patch Changes

- <details><summary>Updated dependencies [ae1e2faaeb6f7a086f8affde4c8a81e55e2a0e04]:</summary>
  - @rocket.chat/media-signaling@0.1.1-rc.1
  - @rocket.chat/core-typings@8.0.0-rc.3
  - @rocket.chat/models@2.0.0-rc.3

  </details>

## 0.2.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.2
  - @rocket.chat/models@2.0.0-rc.2

  </details>

## 0.2.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.1
  - @rocket.chat/models@2.0.0-rc.1

  </details>

## 0.2.0-rc.0

### Minor Changes

- ([#36941](https://github.com/RocketChat/Rocket.Chat/pull/36941)) Makes Voice Calls enabled by default when available

### Patch Changes

- ([#37793](https://github.com/RocketChat/Rocket.Chat/pull/37793)) Fixes improper handling of errors when SIP integration is configured incorrectly

- <details><summary>Updated dependencies [176d5eae3fb249d7d20c3e260d9fadc1a56a2fca, ac11ea05ffadeca978c794ff38d5199d9acb2c29, ac11ea05ffadeca978c794ff38d5199d9acb2c29, ddc935727e9a7275813006d9dcaa7fe866610844, 733c94b996204151f580de2dd7f3402124b70977, 73d9eb2783176954f42aa2cbeda8abf1d49ac260, be80b724a636877294b5e5baa501d070941131dd, ec0f8b435dd12c218adffa8892737c7ced4debb8]:</summary>
  - @rocket.chat/core-typings@8.0.0-rc.0
  - @rocket.chat/models@2.0.0-rc.0
  - @rocket.chat/media-signaling@0.1.1-rc.0
  - @rocket.chat/logger@1.0.0-rc.0

  </details>

## 0.1.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.2
  - @rocket.chat/models@1.8.2

  </details>

## 0.1.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.1
  - @rocket.chat/models@1.8.1

  </details>

## 0.1.0

### Minor Changes

- ([#37378](https://github.com/RocketChat/Rocket.Chat/pull/37378)) Introduces in-chat messages for when a voice call ends

- ([#37386](https://github.com/RocketChat/Rocket.Chat/pull/37386)) Fixes an error where Voice Calls could fail to negotiate webrtc params if both clients requested a renegotiation at the same time

### Patch Changes

- <details><summary>Updated dependencies [83642cbe499ba399329449fb8cd652a0405c0795, 7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 65fbcbed9f64004b953dd9d4182b3fccb8147339, fcb2d1f806c7f2f5c728ed2542cd1a73231a77fd]:</summary>
  - @rocket.chat/models@1.8.0
  - @rocket.chat/core-typings@7.13.0
  - @rocket.chat/media-signaling@0.1.0

  </details>

## 0.1.0-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.2
  - @rocket.chat/models@1.8.0-rc.2

  </details>

## 0.1.0-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.13.0-rc.1
  - @rocket.chat/models@1.8.0-rc.1
  </details>

## 0.1.0-rc.0

### Minor Changes

- ([#37378](https://github.com/RocketChat/Rocket.Chat/pull/37378)) Introduces in-chat messages for when a voice call ends

- ([#37386](https://github.com/RocketChat/Rocket.Chat/pull/37386)) Fixes an error where Voice Calls could fail to negotiate webrtc params if both clients requested a renegotiation at the same time

### Patch Changes

- <details><summary>Updated dependencies [83642cbe499ba399329449fb8cd652a0405c0795, 7f1b834a55b1240c226afde77713262da47f45dc, 5c7e8ec1de894e7b8eeb6e57b0c8a43bd22d2d46, 65fbcbed9f64004b953dd9d4182b3fccb8147339, fcb2d1f806c7f2f5c728ed2542cd1a73231a77fd]:</summary>
  - @rocket.chat/models@1.8.0-rc.0
  - @rocket.chat/core-typings@7.13.0-rc.0
  - @rocket.chat/media-signaling@0.1.0-rc.0

  </details>

## 0.0.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.2
  - @rocket.chat/models@1.7.3
  </details>

## 0.0.4

### Patch Changes

- <details><summary>Updated dependencies [8cbd9bfd0566cbd7d86d8b40ea7d58d6ef382742]:</summary>
  - @rocket.chat/models@1.7.2
  - @rocket.chat/core-typings@7.12.1

  </details>

## 0.0.3

### Patch Changes

- <details><summary>Updated dependencies [d166e2a1ffba4e59361d5f79e8c376fca5cbf12f]:</summary>
  - @rocket.chat/core-typings@7.12.0
  - @rocket.chat/models@1.7.1

  </details>

## 0.0.3-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.4
  - @rocket.chat/models@1.7.1-rc.4

  </details>

## 0.0.3-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.3
  - @rocket.chat/models@1.7.1-rc.3

  </details>

## 0.0.3-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.2
  - @rocket.chat/models@1.7.1-rc.2

  </details>

## 0.0.3-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.1
  - @rocket.chat/models@1.7.1-rc.1

  </details>

## 0.0.3-rc.0

### Patch Changes

- <details><summary>Updated dependencies [d166e2a1ffba4e59361d5f79e8c376fca5cbf12f]:</summary>
  - @rocket.chat/core-typings@7.12.0-rc.0
  - @rocket.chat/models@1.7.1-rc.0

  </details>

## 0.0.2

### Patch Changes

- <details><summary>Updated dependencies [c102712222cc18c050f45f9279f8eafcff3e7e8a, 3e177dbd0b65d70bce8587287ba73b30170eb0f7, b0a4602a4461200b9872b2b073ec56fa55ecb466]:</summary>
  - @rocket.chat/models@1.7.0
  - @rocket.chat/core-typings@7.11.0

  </details>

## 0.0.2-rc.7

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.7
  - @rocket.chat/models@1.7.0-rc.7

  </details>

## 0.0.2-rc.6

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.6
  - @rocket.chat/models@1.7.0-rc.6

  </details>

## 0.0.2-rc.5

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.5
  - @rocket.chat/models@1.7.0-rc.5

  </details>

## 0.0.2-rc.4

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.4
  - @rocket.chat/models@1.7.0-rc.4

  </details>

## 0.0.2-rc.3

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.3
  - @rocket.chat/models@1.7.0-rc.3

  </details>

## 0.0.2-rc.2

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.2
  - @rocket.chat/models@1.7.0-rc.2

  </details>

## 0.0.2-rc.1

### Patch Changes

- <details><summary>Updated dependencies []:</summary>
  - @rocket.chat/core-typings@7.11.0-rc.1
  - @rocket.chat/models@1.7.0-rc.1

  </details>

## 0.0.2-rc.0

### Patch Changes

- <details><summary>Updated dependencies [c102712222cc18c050f45f9279f8eafcff3e7e8a, 3e177dbd0b65d70bce8587287ba73b30170eb0f7, b0a4602a4461200b9872b2b073ec56fa55ecb466]:</summary>
  - @rocket.chat/models@1.7.0-rc.0
  - @rocket.chat/core-typings@7.11.0-rc.0

  </details>

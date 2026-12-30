# @rocket.chat/e2ee-matrix

Matrix end-to-end encryption for Rocket.Chat clients: devices, room keys, recovery, verification and media.

The engine knows nothing about the application around it. The application connects two things:

- `connectMatrixStorage` (`./storage`): the login slots shared with the application. Connect it before the login code
  runs, because a login may have to be retired or resumed before any session exists.
- `connectMatrixHost` (`./host`): REST, the message and room stores, the outbox and the settings a session needs.
  Connect it before `startMatrix`.

The web client does it in `apps/meteor/client/lib/e2ee/matrixStorage.ts` and `matrixHost.ts`.

## Loading

`MatrixClient` is light: it loads the engine (`MatrixEngine`, with the WebAssembly crypto) when a session needs it. A login
that neither publishes a Matrix device nor has one only loads it for the first Matrix message or operation. Import
`MatrixClient`, never `MatrixEngine`.

## Imports

There is no index: import each module by its path (`@rocket.chat/e2ee-matrix/MatrixClient`). The modules that reach the
WebAssembly crypto are heavy, and an index would load them for a caller that only needs an error class or a type.

## Tests

- `yarn testunit` runs the unit tests.
- `yarn test:browser` runs the engine with the real WebAssembly crypto in Chromium. The test that also needs the
  application is `apps/meteor/client/lib/e2ee/tests/MatrixClient.browser.mjs`. CI does not run either of them yet.

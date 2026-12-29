# @rocket.chat/ui-e2ee

The screens of Matrix end-to-end encryption: devices, message recovery, verification, protected logout and room access.

## The injected client

The screens never import engine operations. They read them from `MatrixClientProvider`, whose value is the `MatrixClient`
type in `src/client/MatrixClientContext.ts`. It has the engine operations, the two engine notifications and the login of
this browser. The web client provides the real one in `apps/meteor/client/providers/MatrixClientProvider.tsx`.

What a screen may still import from `@rocket.chat/e2ee-matrix` is light and needs no server: types, error classes
(`MatrixFailures`, `MatrixLocalKeys`) and the per-device flags of `MatrixUse`, which live in `localStorage`.

## Imports

There is no index. Import each module by its path, for example `@rocket.chat/ui-e2ee/devices/MatrixDevices`, so that a
lazy screen does not bring the others with it.

## Tests and stories

- Specs use `mockMatrixClient()` from `src/testing`, whose operations are jest mocks.
- Stories use `FakeMatrixClientProvider`, which answers from the data in `src/testing/fixtures.ts`.
- `yarn visual-regression` compares the stories with the snapshots in `test/snapshots`.
- `yarn test:browser` checks the verification QR code in Chromium.

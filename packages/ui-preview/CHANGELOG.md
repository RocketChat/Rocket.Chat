# @rocket.chat/ui-preview

## 0.1.1-rc.0

### Patch Changes

- ([#44493](https://github.com/RocketChat/Rocket.Chat/pull/44493)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.9, `i18next` to 26.4.7, `react-i18next` to 17.0.21, `zod` to 4.6.7, `cookie` to 2.0.2, `ws` to 8.23.2, `hono` to 4.13.26 and `@hono/node-server` to 2.1.11, `sanitize-html` to 2.18.2, `sharp` to 0.35.6, `isolated-vm` to 7.0.3, `react-virtuoso` to 4.18.26, `@livekit/components-react` to 2.9.26 and `google-libphonenumber` to 3.2.49, plus build and test tooling (Storybook 10.6.10, Babel 7.29.19, Vite 8.2.6, turbo 2.11.14, and the `@types/*` packages). The local `zod` and `cookie` patches are carried over to the new versions. Also bumps `dompurify` to 3.5.1, which fixes the `SAFE_FOR_TEMPLATES` bypass GHSA-hrxw-jjj6-2g2j; Rocket.Chat does not use that option. No behavior changes are expected.

- ([#43828](https://github.com/RocketChat/Rocket.Chat/pull/43828)) Fixes `/api-docs` showing the web client's not-found page instead of the server's API documentation

## 0.1.0

### Minor Changes

- ([#42665](https://github.com/RocketChat/Rocket.Chat/pull/42665)) Adds `npx @rocket.chat/ui-preview <pull request number or URL>`, which runs the web client built for a pull request against any Rocket.Chat server

## 0.1.0-rc.0

### Minor Changes

- ([#42665](https://github.com/RocketChat/Rocket.Chat/pull/42665)) Adds `npx @rocket.chat/ui-preview <pull request number or URL>`, which runs the web client built for a pull request against any Rocket.Chat server

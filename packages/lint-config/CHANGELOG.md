# @rocket.chat/lint-config

## 0.2.0-rc.0

### Minor Changes

- ([#44445](https://github.com/RocketChat/Rocket.Chat/pull/44445)) Drops the `importx/order` rule: imports are now sorted by oxfmt (`sortImports`), so its order no longer depends on the Node.js version

### Patch Changes

- ([#44493](https://github.com/RocketChat/Rocket.Chat/pull/44493)) Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.9, `i18next` to 26.4.7, `react-i18next` to 17.0.21, `zod` to 4.6.7, `cookie` to 2.0.2, `ws` to 8.23.2, `hono` to 4.13.26 and `@hono/node-server` to 2.1.11, `sanitize-html` to 2.18.2, `sharp` to 0.35.6, `isolated-vm` to 7.0.3, `react-virtuoso` to 4.18.26, `@livekit/components-react` to 2.9.26 and `google-libphonenumber` to 3.2.49, plus build and test tooling (Storybook 10.6.10, Babel 7.29.19, Vite 8.2.6, turbo 2.11.14, and the `@types/*` packages). The local `zod` and `cookie` patches are carried over to the new versions. Also bumps `dompurify` to 3.5.1, which fixes the `SAFE_FOR_TEMPLATES` bypass GHSA-hrxw-jjj6-2g2j; Rocket.Chat does not use that option. No behavior changes are expected.

## 0.1.0

### Minor Changes

- ([#43037](https://github.com/RocketChat/Rocket.Chat/pull/43037)) Adds an opt-in `spacing-scale` rule, exported from `@rocket.chat/lint-config/rules` as an oxlint JS plugin, that reports literal spacing values that aren't Fuselage spacing tokens

- ([#43010](https://github.com/RocketChat/Rocket.Chat/pull/43010)) Adds `@rocket.chat/lint-config`, Rocket.Chat's shared oxlint config (`@rocket.chat/lint-config/oxlint.json`), replacing `@rocket.chat/eslint-config`.

## 0.1.0-rc.0

### Minor Changes

- ([#43037](https://github.com/RocketChat/Rocket.Chat/pull/43037)) Adds an opt-in `spacing-scale` rule, exported from `@rocket.chat/lint-config/rules` as an oxlint JS plugin, that reports literal spacing values that aren't Fuselage spacing tokens

- ([#43010](https://github.com/RocketChat/Rocket.Chat/pull/43010)) Adds `@rocket.chat/lint-config`, Rocket.Chat's shared oxlint config (`@rocket.chat/lint-config/oxlint.json`), replacing `@rocket.chat/eslint-config`.

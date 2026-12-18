---
'@rocket.chat/meteor': patch
'@rocket.chat/core-typings': patch
'@rocket.chat/uikit-playground': patch
'@rocket.chat/ddp-streamer': patch
'@rocket.chat/omnichannel-transcript': patch
'@rocket.chat/omnichannel-services': patch
'@rocket.chat/federation-matrix': patch
'@rocket.chat/pdf-worker': patch
'@rocket.chat/xmpp-server': patch
'@rocket.chat/ddp-server': patch
'@rocket.chat/http-router': patch
'@rocket.chat/fuselage': patch
'@rocket.chat/gazzodown': patch
'@rocket.chat/livechat': patch
'@rocket.chat/onboarding-ui': patch
'@rocket.chat/lint-config': patch
'@rocket.chat/mock-providers': patch
'@rocket.chat/storybook-config': patch
'@rocket.chat/ui-account': patch
'@rocket.chat/ui-contacts': patch
'@rocket.chat/ui-emoji-picker': patch
'@rocket.chat/ui-livekit': patch
'@rocket.chat/ui-preview': patch
'@rocket.chat/ui-registration': patch
'@rocket.chat/ui-voip': patch
---

Bumps patch-level dependency updates: `react`, `react-dom` and `react-is` to 19.2.9, `i18next` to 26.4.7, `react-i18next` to 17.0.21, `zod` to 4.6.7, `cookie` to 2.0.2, `ws` to 8.23.2, `hono` to 4.13.26 and `@hono/node-server` to 2.1.11, `sanitize-html` to 2.18.2, `sharp` to 0.35.6, `isolated-vm` to 7.0.3, `react-virtuoso` to 4.18.26, `@livekit/components-react` to 2.9.26 and `google-libphonenumber` to 3.2.49, plus build and test tooling (Storybook 10.6.10, Babel 7.29.19, Vite 8.2.6, turbo 2.11.14, and the `@types/*` packages). The local `zod` and `cookie` patches are carried over to the new versions. Also bumps `dompurify` to 3.5.1, which fixes the `SAFE_FOR_TEMPLATES` bypass GHSA-hrxw-jjj6-2g2j; Rocket.Chat does not use that option. No behavior changes are expected.

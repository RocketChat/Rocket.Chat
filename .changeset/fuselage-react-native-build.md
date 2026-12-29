---
'@rocket.chat/fuselage': minor
---

Adds a React Native build: under the `react-native` export condition, `@rocket.chat/fuselage` resolves to one module per source file in `dist/native`, with each component's native renderer, and also exports `FuselageProvider`, which an app renders once above Fuselage's components to set their theme. `react-native`, `@tamagui/core`, `expo`, `expo-audio` and `expo-video` are optional peer dependencies, needed only by React Native apps.

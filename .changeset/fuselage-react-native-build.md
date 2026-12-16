---
'@rocket.chat/fuselage': minor
---

Adds a React Native build: under the `react-native` export condition, `@rocket.chat/fuselage` resolves to one module per source file in `dist/native`, with each component's native renderer, and also exports `tamaguiConfig` for the app's `TamaguiProvider`. `react-native`, `@tamagui/core`, `expo`, `expo-audio` and `expo-video` are optional peer dependencies, needed only by React Native apps.

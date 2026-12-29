---
'@rocket.chat/meteor': major
'@rocket.chat/i18n': major
'@rocket.chat/apps-engine': minor
---

Removes the Game Center from the room toolbar. Apps that register external components still load, but those components are no longer displayed; `configuration.externalComponents` and the `IPostExternalComponentOpened`/`IPostExternalComponentClosed` handlers are deprecated in the Apps-Engine.

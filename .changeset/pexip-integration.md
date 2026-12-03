---
'@rocket.chat/meteor': minor
'@rocket.chat/core-typings': minor
'@rocket.chat/rest-typings': minor
'@rocket.chat/core-services': minor
'@rocket.chat/models': minor
'@rocket.chat/model-typings': minor
'@rocket.chat/i18n': minor
'@rocket.chat/ui-conference': minor
'@rocket.chat/pexip': minor
---

Adds Pexip Infinity as a built-in video conference provider, configured under Administration > Settings > Pexip Integration. Rocket.Chat answers Pexip's policy server with each conference's name, host and guest PINs, theme and layout, and follows its event sink. With "Add Numeric Alias to Conferences" on, every Pexip conference gets an eight-digit alias SIP endpoints can dial, released when the call ends.

Pexip conferences open in Rocket.Chat's own conference page, with the chat beside the call. Who is in the call comes from Pexip itself: members are matched to their Pexip connections by user id rather than by display name, are marked busy while connected, and stay in the call while any of their windows or devices is. The people panel lists who is waiting in the lobby or at the PIN prompt, including SIP devices and guests who did not join through Rocket.Chat, and keeps the host's Admit and Reject offers up to date.

Adds the `videoconf-share-screen` permission, held by every default role, to restrict who may start sharing their screen in calls whose provider supports it.

---
'@rocket.chat/ui-kit': minor
'@rocket.chat/apps-engine': minor
'@rocket.chat/meteor': minor
---

Adds two UiKit interactions an app can answer with to fill the message composer: `composer.insert` puts text in the composer of the room or thread the user clicked in, replacing or appending to what is there, and `composer.quote` quotes a message of that room. The user still reviews and sends the message. They only work as the direct answer to a click, not when an app pushes them to a user. Apps built with the Apps-Engine use `composerInsertResponse` and `composerQuoteResponse` on the interaction responder.

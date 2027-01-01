---
'@rocket.chat/meteor': patch
---

Fixes the open Omnichannel conversations of an agent being erased, along with the messages of the visitor, when the agent is deleted. The conversations are now closed, as it already happened when the agent is deactivated

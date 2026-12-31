---
'@rocket.chat/meteor': patch
---

Fixes creating a team with an invalid payload, such as a blank name, an unknown type, a malformed member list or owner, or a room id that does not exist, being accepted and failing later with an unrelated error

---
'@rocket.chat/meteor': patch
'@rocket.chat/model-typings': patch
'@rocket.chat/models': patch
---

Fixes teams being left without an owner after a user is deleted. Deleted users are no longer counted as members or owners of their teams, and the member who takes over the main room of a team also becomes an owner of the team

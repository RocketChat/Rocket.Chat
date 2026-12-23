---
'@rocket.chat/meteor': patch
---

Fixes a refused removal from a team, such as one from a Matrix room while Matrix federation is off or one an app prevents, leaving the user in the team's room but no longer a member of the team. Leaving a team, or removing a user from it, along with a channel of a federation that is off is now refused before anything changes

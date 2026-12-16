---
'@rocket.chat/meteor': patch
---

Fixes the internal `sendInvitationEmail` return value so it resolves to `true` after all valid invitations are sent successfully. The REST API already returns `success: true` through its success response helper; existing error behavior is unchanged.

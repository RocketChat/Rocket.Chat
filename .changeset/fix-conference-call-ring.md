---
'@rocket.chat/meteor': patch
---

fix(video-conference): enable ring notifications for group DM calls

Group DM video conference calls sent a `ring` action to room members, but `VideoConfManager` ignored `ring` notifications whenever the Enterprise conference window setting (`VideoConf_Conference_Window_Enabled`) was disabled, and Community Edition did not register a ringing type handler for group DMs.

Fixes:
- Handle `ring` notifications in `VideoConfManager.onVideoConfNotification` regardless of the conference window setting, reusing the existing `handshake: false` direct-join flow
- Register a CE video conference type handler (priority 0) in `apps/meteor/server/configuration/videoConference.ts` that enables `ringing: true` for group DMs (`t === 'd'` with more than 2 members), matching Enterprise policy
- Update `VideoConfManager` unit tests to cover server-originated `ring` handling, direct-join acceptance, and decline behavior without the conference window

Closes #34910

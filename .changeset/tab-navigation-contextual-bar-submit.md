---
'@rocket.chat/fuselage': patch
'@rocket.chat/meteor': patch
---

Fixes clicking a tab of a UIKit `tab_navigation` block in an app contextual bar closing the bar and sending a `viewSubmit` to the app: tabs are now `type="button"`, so they no longer submit the form around the blocks

---
'@rocket.chat/meteor': minor
'@rocket.chat/i18n': minor
'@rocket.chat/core-typings': minor
'@rocket.chat/rest-typings': minor
---

Adds a Teams section to the sidebar when the sidebar rail feature preview is on: it lists the user's teams with the rooms they joined in each, and a search filters teams and rooms by name. Each team has a menu to open its info, members and channels, leave it, move it up or down, and keep its unread rooms in view or on top. The team order and these unread options are saved per user in the new `sidebarTeams` preference of `users.setPreferences`. The rail gets a Teams item, with the unread badge of the team rooms, next to Inbox. The Directory and Contact Center pages hide the Inbox and Teams sidebar, so the page takes its width

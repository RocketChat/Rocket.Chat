---
'@rocket.chat/meteor': patch
---

Fixes a server listening on a unix socket (`UNIX_SOCKET_PATH`) becoming unreachable after `SIGHUP`, the signal that refreshes connected clients: the socket file is no longer removed

---
'@rocket.chat/xmpp-server': patch
---

Fixes four problems in the native XMPP server's startup, connections, shutdown and settings. The server now starts when the license arrives while the XMPP service is still starting; before, it could stay down until the service restarted. A remote server whose XML declaration arrives in more than one piece no longer has its connection closed as malformed. A processing instruction whose name starts with `xml`, such as `<?xml-stylesheet?>`, is now refused rather than taken for the declaration. Messages already sent to remote servers are now delivered when the service stops instead of being lost. Changes to the Domain Allow List now take effect at once, without restarting the service. This restarts the listener and drops every open server-to-server connection, unless only the order, letter case or repetition of the entries changed.

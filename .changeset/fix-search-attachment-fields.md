---
'@rocket.chat/meteor': patch
---

Extended the messages MongoDB text index to include attachment text fields (`text`, `title`, `description`, `pretext`, and `author_name`) so message search matches attachment content.

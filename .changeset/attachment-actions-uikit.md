---
'@rocket.chat/meteor': minor
---

Renders the action buttons of message attachments as UiKit buttons, and has the server handle their click. For a message posted by a bot, app or integration, a button that sends text sends it as the user who clicked, and one that runs a slash command runs it for them; for any other message, and in encrypted rooms, the text is placed in the composer to review and send. Attachments with an image button keep the previous buttons.

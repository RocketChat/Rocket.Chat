# Message attachment actions

The buttons of a message attachment (`attachments[].actions`, deprecated but still sent by integrations and by the server's own features), and what a click on one does.

## Storage is unchanged

A message keeps storing `attachments[].actions` as the sender wrote it. The REST API, the database and the other clients see the same message as before; nothing is converted or migrated. Only how the web client draws the buttons and who handles the click changed.

## The web client draws UiKit buttons

The visible actions of a default attachment (type `button`, with a `text` or an `image_url`, and a `url` or `msg_in_chat_window`) are drawn as one UiKit `actions` block inside the attachment, so `collapsed` still hides them and they stay tied to their attachment. File and quote attachments never had actions and still do not.

A button is named by position, never by content:

| UiKit field | Value |
| --- | --- |
| `appId` | `attachment-actions-core` |
| `blockId` | the index of the attachment in the stored `message.attachments` |
| `actionId` | the index of the action in the attachment's `actions` |

A `url` action is a button with `url`. The block is laid out as part of the attachment: it takes the attachment's width, adds no message padding, and shows every button instead of hiding those past the fifth behind "Show more...".

### Where the buttons stay as they were

The previous buttons, which act in the browser, are kept when the position cannot be trusted or the UiKit button cannot show the action:

- **Image buttons.** A UiKit button has no image, so an attachment with any visible image action keeps all its buttons as before, rather than mixing two renderings in one row.
- **Unknown position.** Attachments nested in a quote, and the views that show a message outside its room (moderation, contact history), do not know where the attachment is in the stored message.
- **End-to-end encrypted messages.** The client reads the decrypted attachments, whose order is not the stored one, and the server cannot read them. These messages never use the server, and the server refuses a click on one.

## The server handles the click

The click says only where the button is: the message, the room, the attachment index and the action index. Each must be a non-empty string, and the indices non-negative integers, or the click does nothing. A visitor can do nothing here. The user must be able to access the room and the message must belong to it. What the button does is read from the stored action, never from the request, and only for an action the clients show.

What the server does with `sendMessage` depends on who posted the message that holds the button. The server only acts on the button of a message posted by a bot, an app or an integration (a user with the `bot` or `app` role, or of type `bot` or `app`, and the `rocket.cat` user, which the server itself posts as). It does not trust the deprecated `bot` field of the message, which a sender can set.

| Action | Result |
| --- | --- |
| `url`, no `msg_in_chat_window`, or no `msg` | nothing |
| `sendMessage` (the default), encrypted room | the text goes to the composer, replacing its content: the server cannot read the room |
| `sendMessage`, message of anyone else | the same, for plain text and for a slash command: the user reviews and sends it |
| `sendMessage`, message of a bot, app or integration, plain text | the server sends the text as the user who clicked, with their permissions |
| `sendMessage`, same, text starting with `/` of a registered command | the server runs the command as the user who clicked, in the room and thread of the click, checking the command's permission as the commands API does |
| `sendMessage`, same, text starting with `/` of an unknown command | sent as a message if the workspace allows unrecognized slash commands, otherwise placed in the composer |
| `respondWithMessage` | the text goes to the composer, replacing its content |
| `respondWithQuotedMessage` | the message of `msgId` is quoted in the composer |

The thread of the answer, and of a message the server sends, is the one the click came from, which the web client now sends with every message block interaction. It is not the thread of the message that holds the button, and it must be in the room of the click.

The server rate limits UiKit interactions, those of apps and of core apps alike, per user or visitor. They were not limited before: the limit was registered after their routes.

## What changes for users

- **Slash commands.** The previous client did not run a slash command from a button: since [#32548](https://github.com/RocketChat/Rocket.Chat/pull/32548) running one needs the sender to allow it, so a `/...` button posted its text as a plain message. This is why the EmailInbox "Send via email as attachment" offer was broken: it posted `/sendEmailAttachment <id>` as an agent message, which went to the customer. Now the server runs the command for a bot, app or integration message, and places the command in the composer for anyone else's.
- **Quoting.** The previous client could quote any message it could fetch, from any room. The server only quotes a message of the room of the click.
- **Errors.** When sending fails (read-only room, muted user, message too long), the previous client showed the error in a toast. A core app cannot answer with an error toast, so the client shows a generic one and the server logs the cause. This is a known difference.
- **Encrypted messages.** See above: their buttons are the previous ones.

## Other clients

Mobile and other clients keep reading `attachments[].actions` and do what they did. Nothing here changes what they receive.

## EmailInbox

- **Reply via email** (an incoming email in an omnichannel room) carries the email in `msg`, so it stays an attachment action that quotes the message, and uses everything above.
- **Send via email as attachment** (a file posted in an email room) is a message with blocks and no text: one button of the `email-inbox-core` app holding the id of the file message. The click needs an open room, the file message in that room, and a user who sent the files or serves the room. It takes the button with one conditional update that says whether it changed the message, and sends only if it did, so a second click sends nothing. The offer becomes a "Sent via email" note, written in the server language like the rest of EmailInbox. If the email cannot be handed to the inbox, or sending fails, the offer is put back so it can be tried again.
- The `/sendEmailAttachment` command stays, and is bound the same way: the message must be in the open room the command runs in, and the caller must be the sender of the files or the agent serving the room. The agent is told the files were sent only once the inbox accepted the email.

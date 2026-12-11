# Email notifications after a push notification

A user who isn't online can be notified of the same message twice: by a push notification on their phone and by email. By default both are sent at the same time.

The `Offline_Message_Delay_After_Push` setting (Email > Offline message) holds the email back when a push notification about the same message is sent to a user who has the mobile app, meaning they have a registered push token. The email waits whether or not the push notification reaches the phone. The delay counts from when the message's notifications are queued, not from when the push notification goes out, so if the queue holds the push notification longer than the delay, the email goes out with it. The email goes into the notification queue as its own entry, with a time before which it must not be sent. The user's other notifications can't pull it forward. If the user reads messages in any room, on any device, before then, all of their queued notifications are dropped and the email is never sent. Otherwise it is sent once the delay is over.

| Value                 | Behavior                                                     |
| --------------------- | ------------------------------------------------------------ |
| `0` (default) or less | the email is sent together with the push notification        |
| `1` to `60`           | the email waits until this many minutes after the message    |
| above `60`            | treated as `60`, so the wait stays inside the queue's expiry |

Users without the mobile app, and messages that get no push notification, are emailed right away as before.

## Limits

- Rocket.Chat can't tell whether a push notification reached the phone. Whether the user read the message stands in for that.
- Reading any room drops all of the user's queued notifications, so reading one room also cancels a pending email about another.
- A read at the very moment the message's notifications are being queued may not cancel the email.

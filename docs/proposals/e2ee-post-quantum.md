# Proposal: post-quantum protection for E2EE room keys

Project: [PROJ-190](https://rocketchat.atlassian.net/browse/PROJ-190). The D numbers are from the [cover sheet](https://rocketchat.atlassian.net/wiki/spaces/RnD/pages/1666121731).

The server stores a copy of each room key for each member, protected with RSA. A person who copies the database today can read the rooms when a quantum computer can break RSA.

## Design

- **User key.** Each user gets a second key pair, X-Wing (ML-KEM-768 with X25519), protected with the same E2EE password.
- **Room key.** The client protects each new room key with the X-Wing key of each member, in the `xwing` format.
- **Existing room.** The first member with an X-Wing key who opens the room replaces the room key. The old messages stay readable.
- **Code.** The client part goes in `packages/ddp-client/src/e2ee`.

## Step 1: new room keys in web, desktop and server (release 9.3, by the end of January 2027)

- Store a list of keys for each user.
- Create the X-Wing key when the user enters the E2EE password.
- Use the `xwing` format in new rooms and for new members.
- Replace the key of existing rooms.
- Show "post-quantum secure" in the room header and on each protected message, in a separate pull request.
- Change nothing in the desktop app, because it runs the web client. A test with 4.19.0-alpha.2 on macOS passed.

## Mobile (in the mobile app repository)

- **Read.** The app must open the `xwing` format, and show "update the app" for an unknown format.
- **User key.** The app must create the X-Wing key, and save all the keys at a password change.
- **Room key.** The app must use the `xwing` format in new rooms, and replace the key of existing rooms.

## Before the release

- **Security.** Security must approve the algorithm and the libraries.
- **Tests.** Old and new clients must work together, and the web client must work in Safari and Firefox.
- **Documentation.** The public E2EE specification must describe the `xwing` format.

## Step 2: old room keys (the team decides after step 1, D4)

- **Reason.** The messages from before the room key change still depend on RSA.
- **Old room keys.** The client must protect them with the X-Wing key of each member, in a separate pull request.
- **Desktop search index.** Its key must come from the X-Wing key, not from the RSA key.
- **RSA.** The old RSA public keys can then be deleted.

## Open questions

- **Algorithm (D1).** Is X-Wing sufficient? CNSA 2.0 requires ML-KEM-1024.
- **Web library (D2).** Is the pure JavaScript of `@noble/post-quantum` acceptable? The cover sheet asks for native cryptography.
- **Mobile library (D2).** Which library do iOS and Android use?
- **Room key change (D3).** Is a random delay necessary? The server accepts only the first change.
- **Old apps (D7).** Does the mobile app that reads the `xwing` format ship first? Old apps cannot open a room with an `xwing` key.
- **Password change.** Is it acceptable that an old app cannot change the password of a user with an X-Wing key?
- **Member with no X-Wing key.** Is it acceptable that this member waits until they enter the E2EE password?
- **Setting off.** Does a room with an `xwing` key keep it?

## Resolved

- **Room key format (D6).** It is a new format, `<key ID>.xwing.<Base64>.<Base64>`. The messages stay in `rc.v2.aes-sha2`.
- **Setting (D5).** `E2E_Enable_Post_Quantum` is on by default. A later version deletes it.
- **Browser support.** The JavaScript library works with no native support, so the client needs no warning message.
- **API.** `public_key` and `private_key` continue to work.

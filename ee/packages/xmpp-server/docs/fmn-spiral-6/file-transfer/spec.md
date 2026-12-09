---
status: implemented
standards: []
code: [src/iq/IqRegistry.ts, src/handlers/parse.ts, src/iq/disco.ts, src/service/XMPPServerService.ts, ../../../apps/meteor/client/lib/rooms/roomTakesFiles.ts]
tests: [src/router/fileTransfer.spec.ts, src/service/messageLabels.spec.ts, ../../../apps/meteor/client/lib/rooms/roomTakesFiles.spec.ts]
---

# Spec: No file transfers over federation

## Summary

No file crosses a server-to-server link in either direction. Remote file offers are refused, a
file URL in a message stays text, and a local message with files is sent as its text alone.

## Motivation

FMN Spiral 6 SREQ-67 asks providers to block all file transfers. The server meets this today
because it has no file transfer, so this spec pins that behaviour with tests. The native XMPP
project's [file transfer spec](../../specs/file-transfer.md) is a draft that would relay files as
out-of-band URLs. If it ships, it has to be off under the FMN profile; that switch belongs to WI-6.15.
The item comes straight from one SREQ, so it has no intent document of its own; it is WI-6.11 in
the plan.

## Behaviour

- **R1** A request IQ that offers or negotiates a file transfer to a local entity (Jingle, stream
  initiation, in-band or SOCKS5 bytestreams, `jabber:iq:oob`, an HTTP upload slot request) MUST be
  answered with `service-unavailable`.
- **R2** A message carrying `<x xmlns='jabber:x:oob'/>` MUST be handled as its text alone: the URL
  is not fetched, and the file is not stored.
- **R3** Disco#info on the server, the MUC service and hosted rooms MUST NOT advertise a file
  transfer feature.
- **R4** A local message with files MUST be sent with its text alone, never with a file, a file URL
  or an out-of-band element.
- **R5** While no file can cross a server-to-server link, the web client MUST NOT offer to send one
  in a room or direct message federated over XMPP, since R4 would drop it unseen. The composer's
  upload, voice message and video message actions are disabled there, and a dropped or pasted file
  is refused, each saying that files can't reach members on other servers over XMPP. The client
  reads this from one check, which file transfer over XMPP turns on when it exists.

## Design

R5 is `roomTakesFiles` in `apps/meteor/client/lib/rooms/roomTakesFiles.ts`, read by the composer's
actions toolbar, its paste handler and the room's drop target. For R1 to R4 no code was needed. The IQ registry (WI-6.1) answers requests without a handler with
`service-unavailable`, and no file transfer handler is registered. The message parser keeps only
the body, and the service sends only `msg`.

## Out of scope

- A setting to turn file transfer on. Nothing to turn on exists yet; see Motivation.
- URLs typed into the text of a message: they are text, not transfers.

## Known defects

None.

## References

- FMN Spiral 6 Service Instructions for Text-based Collaboration v6.0.0, SREQ-67.
- XEP-0066 Out of Band Data, XEP-0096 SI File Transfer, XEP-0047 In-Band Bytestreams,
  XEP-0065 SOCKS5 Bytestreams, XEP-0234 Jingle File Transfer, XEP-0363 HTTP File Upload.

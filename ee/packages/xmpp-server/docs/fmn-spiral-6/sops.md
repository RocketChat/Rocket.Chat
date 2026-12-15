# FMN Spiral 6: chat operating procedures (draft)

Draft for review, written by Claude for the PM's decision D16 of 2026-12-07 (BA-121). It covers
what operators do after the first setup in the [administrator checklist](checklist.md): routine
work, changes, and incidents. Each procedure names the screen or endpoint it uses and the record it
leaves. A mission adapts it to its own command structure; nothing here replaces the mission's
security operating procedures.

Roles used below:

- **Chat administrator:** holds the workspace administrator role.
- **Security officer:** manages the security policy and clearances (`abac-management`).
- **Auditor:** reads the audit trail (`can-audit`).

## Routine

### Daily: profile and links (chat administrator)

1. Open the FMN profile report. It should say the workspace meets the profile. Any deviation is
   handled by the change procedure it names.
2. Read the XMPP security events of the last day, filtered on refusals: `xmpp.tls.peerRejected`,
   `xmpp.link.*` failures, `xmpp.room.join.refused`, `abac.xmpp.message.refused`. A peer refused
   repeatedly goes to incident I1 or I2.

### Weekly: revocation and certificates (chat administrator)

1. Load the mission PKI's latest revocation lists into *Certificate Revocation List (PEM)*. The
   server checks peers with OCSP when their responders are reachable and falls back to these lists;
   on an isolated network the lists are the only source.
2. Check the expiry of the workspace's own certificate. Renew it at least 30 days ahead, through
   change C3.

### Monthly: access review (security officer, auditor)

1. Review the peer clearances screen against the mission's interconnection agreements: one entry
   per peer domain, no more than each agreement allows.
2. Review the users and rooms whose attributes changed, from the ABAC audit log.
3. Export the accounting of each room the mission names (room export; the auditor's export carries
   the room's audit events, SREQ-313) and file it as the mission requires.

## Changes

Every change is made by a named person, is audited by Rocket.Chat, and should be recorded in the
mission's change log with the audit entry's time.

- **C1 Add or remove a peer domain.** Add the domain to *Domain Allow List* and give it a clearance
  on the peer clearances screen no higher than its agreement allows. To remove a domain, take it off
  the allow list first, then remove its clearance. Its open links close, and nothing labelled is
  sent to it again.
- **C2 Change the security policy.** Upload the new SPIF on the security labels screen, compare its
  details with the old one, and activate it at an agreed time. Messages keep their labels. Readers
  are filtered by the new policy at once.
- **C3 Renew the workspace certificate.** Replace *TLS Certificate* and *TLS Private Key* together.
  The listener restarts, and peers reconnect on their next stanza.
- **C4 Change a user's clearance.** Through the attribute store (LDAP) or the user's attributes.
  The user sees the change at once. Messages already received but now above their clearance are
  hidden from them.
- **C5 Publish, change or retract a form.** On **Administration › XMPP Forms**, with the
  `manage-xmpp-forms` permission. Choose the room completed forms land in with its labels and
  members in mind: they follow its rules. A change publishes a new version; completed forms keep the
  fields they were sent with. Retracting tells subscribers and keeps the room and the completed
  forms.

## Incidents

- **I1 A peer's certificate is refused** (`xmpp.tls.peerRejected`, admin banner). Check the reason
  in the event (expired, revoked, unknown authority, wrong name). If revoked, keep the link down and
  inform the peer's administrators through the mission channel. If the mission PKI changed, update
  *Trusted Certificate Authorities* (C3 rules apply).
- **I2 A peer keeps sending refused messages** (`abac.xmpp.message.refused` with
  `peer-not-cleared`, `invalid-label` or `no-label`). Compare the labels it uses with its clearance
  (C1). Raise the clearance only when the agreement allows it. Otherwise, ask the peer to fix its
  labels. `invalid-label` may also mean the two servers run different policies (C2).
- **I3 A message was labelled too low (spill).** Delete the message at once (room moderators or the
  administrator). Record its id, room, label and the readers who could have seen it, from the room's
  read receipts if they are on and from the room's members otherwise. Report it as a security
  incident under the mission's procedure. When the author deletes it, the deletion reaches the
  other servers ([message retraction](message-retraction/spec.md)); a moderator's or the
  administrator's delete stays here, so a message already delivered to another server must then be
  deleted there by that server's administrators.
- **I4 The ABAC service or the policy is unavailable.** Labelled traffic stops in both directions
  (security-labels R20); unlabelled traffic is refused while labels are required. Restore the
  service, then check the profile report.
- **I5 The workspace's key may be compromised.** Revoke the certificate in the mission PKI, issue a
  new one (C3), and inform every peer domain so they load the new revocation list.

## Records kept by Rocket.Chat

- The audit trail: policy, clearance, setting and room attribute changes, and `xmpp.*` link, join
  and message refusals.
- Room exports with classification and, for auditors, the room's audit events.
- The server log: the FMN profile report at start-up and on every setting change.

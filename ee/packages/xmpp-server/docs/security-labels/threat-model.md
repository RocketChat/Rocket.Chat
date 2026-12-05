# Threat model: security labels over federation

The security review of the labels work (WI-7.3 in the plan). Each threat names what an attacker
wants and what stops them, with the requirement and the test that prove it, and what is left. The
attacker is a remote XMPP server, or someone who controls one, unless a row says otherwise. Written
2026-12-04 against the code on `feat/fmn-spiral-6`. It is a desk review: nothing here was tried
against a running peer (see [interop](interop.md)).

## T1 Downgrade: a label stripped or lowered

*Goal:* get a classified message treated as unclassified, on the way in or the way out.

- **Inbound.** With *Label required on every message* on, an unlabelled message is refused
  ([spec](spec.md) R8). A label is read only against the active policy, and one that names a
  classification or category the policy does not have is refused (R2, `LabelCodecError` codes).
  The marking shown is the one the local policy gives; the sender's display marking is ignored. A
  label lowered on purpose by the sending server is that server's statement, and it is still checked
  against the sending domain's clearance (R7).
- **Outbound.** A labelled message carries its label on every stanza (R1), and it is sent only to
  domains cleared for it (R10, R13). A correction keeps the label of the message it replaces, and a
  correction with another label is refused (R18).
- **Left:** with *Label required* off, an unlabelled inbound message is stored unlabelled, so every
  member can read it. The [FMN profile](../fmn-spiral-6/profile/spec.md) reports that setting as
  `labels-optional`. What a peer does with a label after receiving it is out of our reach.

## T2 Spoofed peer

*Goal:* pose as a cleared domain to receive what it is cleared for.

- Under the FMN profile every link needs a certificate from a trusted authority that names the peer's
  domain. This holds for dialback too, and on each domain an inbound link claims
  ([transport security](../fmn-spiral-6/transport-security/spec.md) R2). Revoked certificates are
  refused when a list is configured (R3), and every refusal is logged, audited and shown to
  administrators (R4, [accounting](../fmn-spiral-6/accounting/spec.md) R1, R2).
- A stanza whose `from` domain the link has not authenticated closes the stream with
  `invalid-from` (the native inbound session's spoof check).
- **Left:** under the default profile, dialback accepts a peer without a verifiable certificate
  (ADR 0004), so DNS control is enough to pose as a domain. Clearances should only be given on
  workspaces running the profile; nothing enforces that.

## T3 Policy mismatch between peers

*Goal:* exploit two servers reading the same label differently.

- A label naming another policy is refused (`unknown-policy`). Equivalent labels in the
  `<securitylabel>` are ignored rather than trusted. Each domain's clearance is expressed in the
  local policy's terms, so a decision never depends on the peer's reading.
- **Left:** coalition partners with different SPIFs cannot exchange labelled messages at all until
  equivalence mappings exist; that waits on the STANAG texts (gate G3). The wire format itself is
  provisional for the same reason.

## T4 Probing for hidden messages

*Goal:* learn that a message the attacker may not read exists: its id, a count, its time or its
size.

- Inside Rocket.Chat, phase 4 reads every message list, stream, counter, notification and preview
  as the reader. A notification for a message the recipient is not cleared for carries no content.
- Over XMPP, history on join and the archive are read as the requester's server (history R4, R7),
  and a reflected message reaches only cleared occupants (R13). An archive answer gives no total
  count. This review found that a paging id naming a hidden message was accepted, which told the
  requester the message existed and when. That is fixed: such an id is answered `item-not-found`,
  as an unknown one is (history R7, `src/service/roomHistory.spec.ts`).
- Message ids are random Rocket.Chat ids, or keyed hashes for remote messages (ADR 0014), so they
  reveal neither order nor count.
- **Left:** timing is not measured. A refused message takes a decision that may take longer than an
  accepted one. The side channels phase 4 left open still apply to local readers: moderation
  copies, Apps-Engine events, the AI index and Smarsh. An occupant's own `<message>` that is
  refused shows them that their label was too high, which is intended.

## T5 Hostile XML in a SPIF or a label

*Goal:* crash the server, exhaust its memory or CPU, or read files through the parser.

- Both parsers refuse a DOCTYPE before parsing, so there are no external entities and no entity
  expansion. Sizes are capped before parsing: a SPIF at the administrator's limit (1,024 KB by
  default), a label at 64 KiB. Every failure is the parser's own typed error, with a stable code.
- `ee/packages/security-labels/src/parsers.fuzz.spec.ts` runs 300 mutated SPIFs and 2,000 mutated
  labels from fixed seeds. It also runs an external entity, an entity expansion, 20,000-deep nesting
  and oversize input. It found no other error type, and no input took longer than its bound.
- **Left:** the fuzzing is mutation-based from one SPIF and one label, not coverage-guided. The core's
  own stanza parser (`ltx`) is the native project's and was not fuzzed here.

## T6 Replay of old-policy labels

*Goal:* reuse a label, or a whole stanza, made under a policy that has since changed.

- A replacement policy must have a newer version than the active one (`older-version`,
  `same-as-active`). Labels are read against the policy now active, so a category it dropped is
  refused. Stored messages get their access requirement recomputed when the policy changes
  (phase 4, `recomputeSecurityAccess`).
- A replayed inbound stanza maps to the same keyed message id and is not stored twice (ADR 0014).
- **Left:** a label still valid under the new policy is accepted however old the stanza is. XEP-0258
  has no time-stamp to check it against.

## T7 Failure of the decision point

*Goal:* make enforcement fail open by taking down the ABAC service or corrupting its data.

- If the policy is not loaded, the decision point gives no answer, or the ABAC service is
  unreachable, every labelled stanza is refused or withheld (R20). A domain with no recorded clearance is
  cleared for nothing (R5). A decision that does not come within 10 seconds
  is a refusal (R12).
- **Left:** none found.

## Findings

| # | Finding | Severity | Status |
| --- | --- | --- | --- |
| 1 | Archive paging accepted the id of a hidden message (T4) | low: the id must already be known | fixed: history R7 |
| 2 | Clearances can be given to peers on a workspace without the TLS profile (T2) | medium | open: reported by the profile's health check only when the profile is on |
| 3 | Unlabelled inbound messages are readable by everyone while labels are optional (T1) | medium | by design; reported as `labels-optional` |
| 4 | No timing analysis (T4) | unknown | open |

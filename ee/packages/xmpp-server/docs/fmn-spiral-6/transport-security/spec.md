---
status: implemented
standards: [RFC 6120, RFC 9325, XEP-0178, XEP-0220]
code: [src/s2s/tlsProfile.ts, src/s2s/saslExternal.ts, src/stream/XmppStream.ts, src/stream/InboundSession.ts, src/stream/OutboundSession.ts, src/s2s/S2SManager.ts, src/config.ts, src/service/XMPPServerService.ts]
tests: [src/s2s/tlsProfile.spec.ts, src/stream/XmppStream.spec.ts, tests/integration/transport-security.spec.ts]
---

# Spec: Transport security under the FMN profile

## Summary

A TLS profile, `fmn-spiral-6`, secures server-to-server links as FMN Spiral 6 asks. It allows only
strong TLS 1.2 suites and accepts only peers whose certificate a trusted authority signed for their
domain, even when they authenticate by dialback. It can check certificates against a revocation
list, and it ends sessions after 48 hours. Every peer refused for its certificate is reported to
the administrator.

## Motivation

The native project secures links as [ADR 0004](../../adr/0004-starttls-required-sasl-external-preferred-dialback-fallback.md)
decides. STARTTLS is required, SASL EXTERNAL is used when the certificate allows it, and dialback is
the fallback for any peer, including one with a self-signed certificate. That posture suits the
public XMPP network. A mission network asks for more. FMN Spiral 6 keeps dialback (SREQ-66, 131),
but over mutual TLS. It asks that certificates be checked for revocation (SREQ-230), that a failed
certificate check alerts an administrator (SREQ-421), and that TLS and its sessions follow PRF-165
and PRF-164. This is WI-6.10 in the plan; it has no intent document of its own.

## Behaviour

- **R1** Under the `fmn-spiral-6` profile, every handshake, in both directions, MUST accept TLS 1.3
  or TLS 1.2. TLS 1.2 MUST use only the four suites RFC 9325 section 4.2 recommends:
  ECDHE-ECDSA and ECDHE-RSA with AES-128-GCM-SHA256 and AES-256-GCM-SHA384. The profile MUST
  NOT start without TLS material, nor with `requireTls` disabled.
- **R2** Under the profile, a peer MUST present a certificate that a trusted authority signed and
  that names the peer's domain (ADR 0005). This holds on every link, whether the peer then
  authenticates by SASL EXTERNAL or by dialback. On an outbound link, the peer's certificate MUST
  be checked right after TLS, and the link refused when it fails. On an inbound link, a dialback
  request from a peer whose certificate does not name the domain it claims MUST close the stream
  with `policy-violation` before any dialback verification is made.
- **R3** When a certificate revocation list is configured (`tls.crl`), every handshake MUST check
  the peer's certificate against it, under either profile.
- **R4** Every peer refused under R2 MUST raise `tls.peerRejected` with the domain, the direction
  and the reason: `no-tls`, `no-certificate`, `untrusted-certificate` or `name-mismatch`. The
  integration service MUST log the refusal at error level, and audit it and tell administrators as
  [accounting](../accounting/spec.md) R1 and R2 ask.
- **R5** Under the profile, a link MUST be closed once it has been authenticated for 48 hours, or
  for `maxSessionAgeMs` when that is set. The next stanza to that domain opens a new link.
- **R6** Under the default profile, links MUST behave as ADR 0004 decides, except where R3 applies.

## Design

`tlsProfile` and `maxSessionAgeMs` are options of the protocol core (`src/config.ts`). The
[FMN profile](../profile/spec.md) setting turns the profile on, and its trust anchor and revocation
list settings fill `tls.ca` and `tls.crl`.
`tlsSecurityOptions` (`src/s2s/tlsProfile.ts`) turns the profile and the revocation list into the
TLS options both sides hand to `XmppStream.upgradeToTls`. `peerCertificateProblem`
(`src/s2s/saslExternal.ts`) judges a certificate exactly as the SASL EXTERNAL check does, and also
says why it fails. The outbound session checks it after STARTTLS. The inbound session checks it on
each dialback request, for the domain that request claims, because one inbound link can carry
several domains. Both report a refusal through a callback, and `S2SManager` turns it into the
`tls.peerRejected` event.

Under the profile the server departs from ADR 0004 in one point: dialback no longer accepts a peer
whose certificate cannot be verified. It still exists as an authentication method, as SREQ-66 asks,
but only over a link whose certificate already proves the domain. Under the default profile ADR 0004
holds unchanged, so the native project's behaviour on the public network does not move.

The native project's accepted [accreditation-readiness](../../intents/accreditation-readiness.md)
intent proposes a fail-closed switch that refuses any peer without a verified certificate, with
configurable trust anchors. It has no spec yet. When it lands, this profile should turn that switch
on rather than keep its own check; R2 is written so the two agree.

Building this showed that the receiving side never verified a peer's certificate. Node judges the
certificate only on a socket that a TLS server accepts, and the STARTTLS upgrade built its socket by
hand. So inbound SASL EXTERNAL was never offered. That fix is its own commit, below this one.

## Out of scope

- OCSP and OCSP stapling. Revocation is checked only against a configured list (R3); the list's
  refresh is the operator's job.
- Direct TLS (XEP-0368), as in ADR 0004.

## Known defects

None.

## Open questions

- **Q1** Does an FMN interop check expect the server to refuse a dialback-only peer outright, rather
  than accept dialback over a verified certificate? This spec reads SREQ-66 and 131 as the latter.
- **Q2** Should the 48-hour cap close a link that is busy at that moment, or wait for it to fall
  idle? R5 closes it; the queue reopens a link on the next stanza.

## References

- RFC 6120 section 13.7 (certificates); RFC 9325 (TLS recommendations); XEP-0178 (SASL EXTERNAL);
  XEP-0220 (Server Dialback).
- FMN Spiral 6 Service Instructions for Text-based Collaboration v6.0.0: SREQ-66, 131, 230, 421;
  PRF-164, 165.
- [ADR 0004](../../adr/0004-starttls-required-sasl-external-preferred-dialback-fallback.md),
  [ADR 0005](../../adr/0005-peer-certificates-name-a-domain-by-dnsname-srvname-or-xmppaddr.md).

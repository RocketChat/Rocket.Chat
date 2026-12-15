---
status: implemented
standards: [RFC 6120, RFC 9325, RFC 6960, RFC 6066, XEP-0178, XEP-0220]
code: [src/s2s/tlsProfile.ts, src/s2s/saslExternal.ts, src/s2s/ocsp.ts, src/s2s/revocation.ts, src/stream/XmppStream.ts, src/stream/InboundSession.ts, src/stream/OutboundSession.ts, src/s2s/S2SManager.ts, src/config.ts, src/service/configuration.ts, src/service/XMPPServerService.ts]
tests: [src/s2s/tlsProfile.spec.ts, src/s2s/ocsp.spec.ts, src/stream/XmppStream.spec.ts, src/service/fmnProfile.spec.ts, tests/integration/transport-security.spec.ts, tests/integration/ocsp.spec.ts]
---

# Spec: Transport security under the FMN profile

## Summary

A TLS profile, `fmn-spiral-6`, secures server-to-server links as FMN Spiral 6 asks. It allows only
strong TLS 1.2 suites and accepts only peers whose certificate a trusted authority signed for their
domain, even when they authenticate by dialback. It checks certificates for revocation with OCSP,
falling back to a revocation list, and it ends sessions after 48 hours. Every peer refused for its certificate is reported to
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
- **R7** Under the profile, unless OCSP is turned off (R11), every handshake, in both directions,
  MUST ask whether the peer's certificate was revoked, once the certificate passes R2 and R3. The
  question goes to each OCSP responder the certificate names in its Authority Information Access
  extension, over HTTP, with a 3-second time-out. A certificate that is itself a trust anchor has
  no issuer to ask and MUST NOT be checked. A usable answer MUST be reused for the same issuer and
  serial number until its next update, and peers checked at the same time MUST share one question.
- **R8** A response MUST be used only when it is a successful basic response that is all of:
  - signed with RSA or ECDSA over SHA-256, SHA-384 or SHA-512;
  - signed by the certificate's issuer, or by a current certificate the issuer signed for OCSP
    signing and that the response carries;
  - about the peer's certificate, by issuer name hash, issuer key hash and serial number;
  - current: its this-update at most 5 minutes ahead of the local clock, and its next update not
    passed. A response with no next update stays current for one hour after its this-update.
- **R9** On an outbound link the server MUST ask the peer to staple an OCSP response to its
  certificate, and MUST use a usable stapled response before asking the responder. An inbound peer
  is a TLS client and cannot staple, so it is always asked about.
- **R10** A good status MUST let the link go on. A revoked status MUST refuse the peer as R2 refuses
  an untrusted certificate: reason `untrusted-certificate`, detail `CERT_REVOKED`, with the event,
  log, audit and alert of R4, whatever a revocation list says. When OCSP cannot tell (no responder
  named, none reachable in time, `unknown`, or no usable response), a configured revocation list
  decides: the handshake already checked the certificate against it (R3), and a list that does not
  cover the issuer already refuses the peer. With no list, the peer MUST be refused with detail
  `REVOCATION_UNKNOWN`. An inbound peer MUST NOT be offered SASL EXTERNAL before its revocation
  status is known, nor once it is refused, so that it reaches the R2 refusal through dialback.
- **R11** `XMPP_Server_TLS_OCSP`, on by default and shown only under the profile, turns R7 to R10
  off for a network with no OCSP responder; R3 still applies. Changing it MUST restart the
  listener.

## Design

`tlsProfile` and `maxSessionAgeMs` are options of the protocol core (`src/config.ts`). The
[FMN profile](../profile/spec.md) setting turns the profile on, and its trust anchor and revocation
list settings fill `tls.ca` and `tls.crl`. The OCSP setting fills `ocsp`, which only the profile
reads.
`tlsSecurityOptions` (`src/s2s/tlsProfile.ts`) turns the profile and the revocation list into the
TLS options both sides hand to `XmppStream.upgradeToTls`. `peerCertificateProblem`
(`src/s2s/saslExternal.ts`) judges a certificate exactly as the SASL EXTERNAL check does, and also
says why it fails. The outbound session checks it after STARTTLS. The inbound session checks it on
each dialback request, for the domain that request claims, because one inbound link can carry
several domains. Both report a refusal through a callback, and `S2SManager` turns it into the
`tls.peerRejected` event.

`OcspChecker` (`src/s2s/ocsp.ts`) builds the request, reads and verifies the response, and keeps
the answers; it uses jsrsasign, already used by `apps/meteor`, for the OCSP encoding, and Node's
`X509Certificate` and `crypto.verify` for everything else. `PeerRevocationCheck`
(`src/s2s/revocation.ts`) turns its answer and whether a list is configured into a verdict. One
instance lives in `S2SManager`, so the cache is shared by every link. The outbound session awaits
the verdict right after STARTTLS. The inbound session starts it right after STARTTLS, holds its
stream features until it is known, and awaits it on SASL EXTERNAL and on each dialback request.
Node applies the revocation list during the handshake and refuses an issuer the list does not cover
(`UNABLE_TO_GET_CRL`), which is why the fallback of R10 needs no check of its own.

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

- Stapling an OCSP response to this server's own certificate, and OCSP nonces: a response is
  bounded by its next update instead (R8).
- OCSP under the default profile.
- Fetching or refreshing revocation lists from their distribution points; the list's refresh is
  the operator's job.
- Direct TLS (XEP-0368), as in ADR 0004.

## Known defects

None.

## Open questions

- **Q1** Does an FMN interop check expect the server to refuse a dialback-only peer outright, rather
  than accept dialback over a verified certificate? This spec reads SREQ-66 and 131 as the latter.
- **Q2** Should the 48-hour cap close a link that is busy at that moment, or wait for it to fall
  idle? R5 closes it; the queue reopens a link on the next stanza.
- **Q3** R10 fails closed: with OCSP on and no revocation list, a peer whose status no responder
  gives is refused. This spec said nothing on the point before, so this is an implementation
  choice for the product manager to confirm (decision D12 settled OCSP with the list as fallback).
- **Q4** R7 does not check a peer certificate that is itself a trust anchor, such as a self-signed
  certificate an operator trusts directly; removing it from the anchors is how it is revoked.
  Confirm this suits FMN interop tests.
- **Q5** The time-out (3 s), the clock skew (5 min) and the life of a response without a next
  update (1 h) are fixed. Should an operator be able to change them?

## References

- RFC 6120 section 13.7 (certificates); RFC 9325 (TLS recommendations); RFC 6960 (OCSP); RFC 6066
  section 8 (certificate status request, stapling); XEP-0178 (SASL EXTERNAL); XEP-0220 (Server
  Dialback).
- FMN Spiral 6 Service Instructions for Text-based Collaboration v6.0.0: SREQ-66, 131, 230, 421;
  PRF-164, 165.
- [ADR 0004](../../adr/0004-starttls-required-sasl-external-preferred-dialback-fallback.md),
  [ADR 0005](../../adr/0005-peer-certificates-name-a-domain-by-dnsname-srvname-or-xmppaddr.md).

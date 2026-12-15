---
status: implemented
standards: []
code: [src/service/configuration.ts, src/service/helpers/fmnProfile.ts, src/service/XMPPServerService.ts, ../../../apps/meteor/server/settings/federation-service.ts, ../../../packages/core-services/src/types/IXMPPServerService.ts]
tests: [src/service/fmnProfile.spec.ts]
---

# Spec: FMN Spiral 6 profile

## Summary

One administration setting puts the XMPP server in the FMN Spiral 6 profile. It turns on what has
no setting of its own, and a health check reports every other setting that keeps the workspace
from the profile.

## Motivation

Several Spiral 6 items are core options that no administrator can reach: the TLS profile
([transport security](../transport-security/spec.md)) and room administration from XMPP clients
([managed rooms](../managed-rooms/spec.md) R9 to R11). Other items rest on settings an
administrator already has: security labels, required labels, the domain allow list, peer
clearances. A mission network needs one switch for the first kind, and a way to see where the
second kind falls short, rather than a checklist kept by hand. This is WI-6.15 in the plan; it has
no intent document of its own.

## Behaviour

- **R1** With `XMPP_Server_FMN_Profile` on, the server MUST run the `fmn-spiral-6` TLS profile and
  answer room administration and configuration requests from XMPP clients. With it off, it MUST
  run the default TLS profile and answer neither.
- **R2** The trust anchors (`XMPP_Server_TLS_CA`) and the certificate revocation list
  (`XMPP_Server_TLS_CRL`), when set, MUST be used on every link under either profile. Changing the
  profile, the anchors or the list MUST restart the listener.
- **R3** The profile MUST NOT change any other setting. Each one it needs and finds unmet is a
  deviation:
  - `tls`: no TLS certificate or key, so the listener does not start under the profile.
  - `trust-anchors`: no trust anchors, so peers are checked against the system's public
    authorities only.
  - `revocation`: no revocation list and OCSP turned off (`XMPP_Server_TLS_OCSP`), so nothing
    checks peer certificates for revocation (SREQ-230; [transport security](../transport-security/spec.md)
    R7 to R11).
  - `open-federation`: no domain allow list, so any domain may connect.
  - `labels-off`: security labels are not on (ABAC, the label setting and an active policy).
  - `labels-optional`: a message may be sent without a label.
  - `peer-clearance`: an allowed domain has no clearance, so it receives nothing labelled. Checked
    only while labels are on.
  - `user-search`: user search (`XMPP_Server_User_Search`) is off, so other servers cannot search
    this server's users (PRF-176; [remote rooms](../remote-rooms/spec.md) R7).
- **R4** While the profile is on, the service MUST log the deviations at warning level each time
  any of them may have changed: at start, when a setting it reads changes, when the security
  policy changes and when a peer clearance changes. It MUST log once that the workspace meets the
  profile when none is left.
- **R5** The service MUST answer `fmnProfileStatus` with whether the profile is on and the current
  deviations, for an endpoint or a screen to show.

File transfers stay blocked and security events stay logged whatever the profile says
([file transfer](../file-transfer/spec.md), [accounting](../accounting/spec.md)), so neither is a
deviation.

## Design

`readXMPPServerConfiguration` reads the three settings with the others, and the OCSP setting.
`toCoreConfig` turns the profile into the core's `tlsProfile`, `roomAdministration` and `ocsp`
options and hands the anchors and the list to `tls.ca` and `tls.crl`. They join the configuration fingerprint, so a change restarts the
listener.

`fmnProfileDeviations` (`src/service/helpers/fmnProfile.ts`) is a pure function of the
configuration, whether labels are on and required, and the domains holding a clearance. The service
keeps the last report and logs it only when it changed, so a setting saved twice logs once.

`GET xmpp/fmn-profile` returns `fmnProfileStatus` to those with `view-privileged-setting`, under
the `federation` licence module. The *FMN profile* tab of the ABAC admin page, offered to them while
the XMPP server is on, shows it: whether the profile is on and, for each deviation, the service's
text, what to change and a button to the screen where it changes. A deviation the page has no
guide for is shown by its id and text.

## Out of scope

- Turning on settings the profile needs. An administrator chooses the policy, the allow list and
  the clearances; the profile cannot guess them.
- Giving room moderators `set-moderator`. Under the profile a room moderator makes moderators from
  XMPP through the room instead ([managed rooms](../managed-rooms/spec.md) R13).

## Known defects

None.

## References

- FMN Spiral 6 Service Instructions for Text-based Collaboration v6.0.0: SREQ-66, 131, 230, 421;
  PRF-2, 164, 165.
- [Transport security](../transport-security/spec.md), [managed rooms](../managed-rooms/spec.md),
  [security labels](../../security-labels/spec.md) R4, R5.

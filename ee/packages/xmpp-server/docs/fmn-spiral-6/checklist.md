# FMN Spiral 6: administrator checklist

What an administrator sets up to run a Rocket.Chat workspace in the FMN Spiral 6 profile, in the
order that works. Each step names the screen and the setting. Once the profile is on, the server
log lists every step still missing (see step 5), so this page is for the first setup and the log is
for every day after. This is WI-6.14 in the plan.

The workspace needs an Enterprise licence with the `abac` and `federation` modules.

## 1. One mission security policy

CFG-1108 and BA-120 ask for one label catalog per mission. In Rocket.Chat that catalog is the
mission's SPIF.

- **Administration › ABAC › Settings:** turn on *Enable attribute-based access control (ABAC)*
  (`ABAC_Enabled`) and keep *Policy decision point (PDP)* (`ABAC_PDP_Type`) on *Local*. Labels
  need the local PDP.
- **Administration › ABAC › Security labels:** upload the mission SPIF as the security policy and
  activate it. The details show its classifications, categories and markings; check them against
  the mission's before you go on. Only one policy is active at a time, which is what CFG-1108 asks.
- Never commit a mission SPIF, or the NATO one, to a repository.

## 2. Labels on every message

- In the same tab, turn on *Security labels on messages* (`ABAC_Security_Labels_Enabled`).
- Keep *Label required on every message* (`ABAC_Security_Labels_Required`) on. It is on by
  default; the profile reports it when it is off.
- Choose *Default room label* (`ABAC_Security_Labels_Default_Room_Label`): with *None* a sender
  picks a label for each message until the room sets a default.

## 3. Clearances

- Give each user their clearance as ABAC attributes from the policy (**Administration › Users**, or
  the attribute store the workspace uses).
- Give each room its classification as room attributes. A room's attributes are its clearance: a
  message above them is refused in that room.
- Give each peer domain its clearance in **Administration › ABAC › Server clearances** (or with
  `PUT /api/v1/abac/xmpp/peers/:domain/clearance`). A domain with no clearance receives nothing
  labelled.

## 4. XMPP federation

**Administration › Settings › Federation › XMPP Server (Native):**

- *Enabled* (`XMPP_Server_Enabled`), *XMPP Domain* (`XMPP_Server_Domain`), and the DNS SRV records
  the domain's alert describes.
- *TLS Certificate (PEM)* and *TLS Private Key (PEM)*: a certificate from the mission PKI that
  names the domain and the MUC subdomain.
- *Trusted Certificate Authorities (PEM)* (`XMPP_Server_TLS_CA`): the mission PKI's authorities.
  Without them, peers are checked against the system's public authorities.
- *Certificate Revocation List (PEM)* (`XMPP_Server_TLS_CRL`): the mission PKI's revocation lists.
  Keeping them current is your job: the server does not fetch them (SREQ-230).
- *Check Certificates with OCSP* (`XMPP_Server_TLS_OCSP`): on unless the network has no OCSP
  responder. When a responder cannot answer, the revocation list decides; with neither, the peer
  is refused.
- *Domain Allow List* (`XMPP_Server_Domain_Allow_List`): the mission's peer domains. Left empty,
  any domain may federate.
- *Publish Forms* (`XMPP_Server_Forms`), when the mission exchanges forms (PRF-175, PRF-118):
  first publish a DNS SRV record for `pubsub.<domain>` and name it in the TLS certificate, then
  turn it on. Forms are published on **Administration › XMPP Forms** by holders of the
  `manage-xmpp-forms` permission (administrators by default); *Import test form* publishes a SITREP
  test form into a room you pick. See [forms over pub-sub](pubsub-forms/spec.md).
- *FMN Spiral 6 Profile* (`XMPP_Server_FMN_Profile`): on. This runs the TLS profile (mutual TLS,
  TLS 1.3 or the four RFC 9325 TLS 1.2 suites, links closed after 48 hours) and lets room owners,
  admins and moderators on other servers manage hosted rooms from their XMPP clients.

## 5. Check the log

While the profile is on, the server logs at warning level *The workspace falls short of the FMN
Spiral 6 profile* with one entry per missing step: `tls`, `trust-anchors`, `revocation`,
`open-federation`, `labels-off`, `labels-optional`, `peer-clearance`. It logs *The workspace meets
the FMN Spiral 6 profile* once nothing is missing. **Administration › ABAC › FMN profile** shows the
same report, with what to change for each step. See the [profile spec](profile/spec.md).

Every refused peer certificate is also logged, audited as `xmpp.tls.peerRejected` and shown to
administrators in a banner ([accounting](accounting/spec.md)).

## 6. What the profile does not need you to do

- File transfers over XMPP are refused whatever the settings ([file transfer](file-transfer/spec.md)).
- Security events and room accounting are always recorded ([accounting](accounting/spec.md)).
- Every hosted room tells joiners it is logged ([logged room](logged-room/spec.md)).

## After the setup

Routine work, changes and incidents are in the [operating procedures](sops.md).

## Not built

- High availability: one process serves a domain (WI-6.13, plan Q12).

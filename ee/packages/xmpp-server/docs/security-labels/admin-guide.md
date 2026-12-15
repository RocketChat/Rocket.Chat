# Admin guide: security labels and the FMN Spiral 6 profile

For workspace administrators. It covers turning labels on, loading the security policy, giving
peer servers their clearance, running the FMN Spiral 6 profile, and what to watch once it runs. The
behaviour is specified in [spec.md](spec.md) and [the FMN Spiral 6 specs](../fmn-spiral-6/README.md);
what is known to be missing is in the [threat model](threat-model.md) and the
[conformance table](../fmn-spiral-6/conformance.md).

## Before you start

- An enterprise licence with the `abac` module, plus the federation module for XMPP.
- Attribute-based access control on, with the local decision point (*ABAC* settings). Security
  labels are not available with an external decision point.
- Members' attributes set (from LDAP or by hand). A reader sees a labelled message only when their
  attributes clear its label.
- For federation: the XMPP server running (`xmpp-server-service`), see [operations](../operations.md).

## 1. Load the security policy

*Administration → ABAC → Security labels → Security policy.* Upload the policy as a SPIF file
(`.xml` or `.spif`). It is checked before anything changes: the page lists its classifications,
categories and markings, and only then can it be activated.

- A file above *Maximum SPIF size (KB)* (1,024 by default) is refused before it is read.
- A replacement must carry a newer version than the active policy.
- Activating a policy replaces the workspace's local attributes. Rooms whose access came from them
  may become public until their owners set it again; the confirmation says so.
- Deleting the policy stops new labels. Messages keep the labels they have.

Never commit a real policy file to a repository. The tests use an exercise policy
(`ee/packages/security-labels/src/fixtures`).

## 2. Turn labels on

Settings under *ABAC → Security labels*:

| Setting | Default | What it does |
| --- | --- | --- |
| Security labels on messages | off | Members attach a label from the policy to each message. |
| Label required on every message | on | Rooms with labels on refuse unlabelled messages, from apps, bots and webhooks too. Over XMPP, unlabelled inbound messages are refused. |
| Default room label | none | The label a new message starts with in a room with no default of its own: none, lowest or highest. |
| Label display | short | How a label is shown on a message. |
| Label after sending | keep | Whether the composer keeps the last label or returns to the room default. |
| Text edits on labeled messages | on | Senders may edit the text; the label never changes after sending. |

Those who manage a room's attributes turn labels on for the room and pick its default label.

## 3. Give peer servers a clearance

A remote server receives only the labelled messages its clearance covers. One with no clearance
receives none (R5). Set clearances in **Administration › ABAC › Server clearances**, offered while
security labels are on: *Add server clearance* takes the server's domain and the attributes it is
cleared for, in the same keys and values a member's attributes use; a label reaches the peer only
when those attributes clear it. Each row's menu edits or removes the clearance.

The REST API does the same:

```http
PUT /api/v1/abac/xmpp/peers/<domain>/clearance
```

Its body gives the peer's ABAC attributes (`abacAttributes`). `GET /api/v1/abac/xmpp/peers` lists
the peers and their clearances a page at a time (`filter` matches part of the domain), `GET` on the
same path as the `PUT` reads one, and `DELETE` there removes one. Every change is written to the
audit log.

Give clearances only on a workspace that runs the FMN profile (step 4). Without it, a peer can be
accepted without a certificate that proves its domain ([threat model](threat-model.md) T2).

## 4. Run the FMN Spiral 6 profile

Settings under *Federation → XMPP Server*:

| Setting | What it does |
| --- | --- |
| FMN Spiral 6 Profile | Requires mutual TLS (TLS 1.3, or the four RFC 9325 TLS 1.2 suites) and 48-hour links. Lets owners, admins and moderators on other servers manage hosted rooms from their XMPP clients. |
| Trusted Certificate Authorities (PEM) | The authorities that sign peer certificates. Empty means the system's public authorities. |
| Certificate Revocation List (PEM) | Lists every peer certificate is checked against. Keeping them current is up to you. |
| Check Certificates with OCSP | On by default, under the profile only. Asks each peer certificate's OCSP responder whether it was revoked; when the responder cannot answer, the revocation list decides, and without one the peer is refused. Turn it off on a network with no responder. |

When the profile is on, the service checks the workspace against it at start and after every
change. It logs either *The workspace meets the FMN Spiral 6 profile* or a warning that names each
deviation:

| Deviation | Fix |
| --- | --- |
| `tls` | Set the TLS certificate and key. |
| `trust-anchors` | Set the trusted authorities to the mission's CA. |
| `revocation` | Set a revocation list, or turn *Check Certificates with OCSP* on. |
| `open-federation` | Set a domain allow list with the mission's domains. |
| `labels-off` | Turn ABAC and security labels on, and activate a policy. |
| `labels-optional` | Turn *Label required on every message* on. |
| `peer-clearance` | Give each peer a clearance (step 3). |

The same report, with what to change for each deviation and a button to the screen where it
changes, is the **FMN profile** tab of **Administration › ABAC**. It is offered while the XMPP
server is on, to those who may view privileged settings.

The [checklist](../fmn-spiral-6/checklist.md) walks through a full setup.

## REST API

All endpoints need the `abac` licence module.

| Endpoint | Who | Purpose |
| --- | --- | --- |
| `POST abac/security-policy.check` | `abac-management` or `manage-abac-admin-settings` | Check a SPIF (`xml`, `fileName`) without activating it |
| `POST abac/security-policy` | same | Activate a SPIF |
| `GET abac/security-policy` | same | The active policy |
| `DELETE abac/security-policy` | same | Delete the active policy |
| `GET abac/xmpp/peers` | same | Peers and their clearances, a page at a time; `filter` matches part of the domain |
| `GET abac/xmpp/peers/:domain/clearance` | same | One peer's clearance |
| `PUT abac/xmpp/peers/:domain/clearance` | same | Set a peer's clearance |
| `DELETE abac/xmpp/peers/:domain/clearance` | same | Remove a peer's clearance |
| `POST abac/rooms/:rid/security-labels` | the room's attribute managers | Turn a room's labels on or off and set its default label |
| `GET abac/rooms/:rid/security-labels/options` | anyone who can open the room | The labels the user may give in the room |
| `POST abac/security-labels/describe` | any signed-in user | The marking of a label |

`chat.sendMessage`, `chat.postMessage` and `chat.update` take a `securityLabel`
(`policyId`, `classification`, `categories`). Request and response shapes are in
`apps/meteor/ee/server/api/abac/schemas.ts` and `packages/rest-typings/src/v1/chat.ts`.

## Operations

What to watch once it runs:

- **Logs of `xmpp-server-service`.** The profile report (step 4) and every peer refused for its
  certificate.
- **Audit log.** Policy activations and deletions, clearance changes, and peer certificate refusals,
  with the system as actor ([accounting](../fmn-spiral-6/accounting/spec.md) R1). Auditors
  (`can-audit`) read the `xmpp.*` events in **Audit › XMPP security events**.
- **Admin banner.** A peer refused for its certificate raises a banner that names it (accounting R2).
- **Fails closed.** If the policy is not loaded, the decision point gives no answer, or the ABAC
  service is unreachable, labelled messages are refused or withheld rather than delivered (R20).
  Delivery resumes once the ABAC service answers again.
Known limits: labels need the local decision point; equivalent labels
between different policies wait on gate G3; Virtru's decision point is out of scope.

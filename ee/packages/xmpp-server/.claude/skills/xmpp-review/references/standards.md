# Standards that decide most findings

Each anchor below was checked to resolve to the section named. Paraphrases are short; fetch
the section and quote it yourself (one short quote per comment) when a comment rests on
the exact wording.

## RFC 7622: XMPP Address Format

- **§3.3 Localpart**: <https://www.rfc-editor.org/rfc/rfc7622.html#section-3.3>
  - A localpart is 1 to 1023 octets, measured after normalization, mapping and UTF-8
    encoding.
  - It is an instance of the PRECIS UsernameCaseMapped profile (RFC 7613), which maps
    uppercase to lowercase. Two localparts differing only in case name the same account.
  - RFC 6122 used Nodeprep instead; it case-folded too. Older servers still implement it.
- **§3.2 Domainpart**: <https://www.rfc-editor.org/rfc/rfc7622.html#section-3.2>. A
  trailing dot is stripped before comparison; domains are compared after lowercasing.
- **§4**: servers enforce the rules where they can and reject malformed stanzas with
  `<jid-malformed/>`. There is no named error for an over-long localpart beyond that.

This package declares localpart PRECIS out of scope (`docs/specs/addressing.md`, Out of
scope). Use that as context, not as a reason to drop an interop finding: what peers do
still decides whether messages arrive.

## XEP-0106: JID Escaping

- **§4.1 Native Processing**: <https://xmpp.org/extensions/xep-0106.html#bizrules-processing>
  - §4.1.2: a server or gateway may unescape for external systems (LDAP is the example),
    but only after the UsernameCaseMapped profile has been applied. So: case-fold, then
    unescape, then look up.
  - §4.1.4/§4.1.5: never send or compare the unescaped form of a disallowed character.
- **§3.1**: case is significant in escape sequences, which use lowercase hex (`\5c`, never
  `\5C`), because UsernameCaseMapped folds to lowercase.
- **§4.3 Unescaping**: <https://xmpp.org/extensions/xep-0106.html#unescaping>. Sequences
  for characters not on the list are left alone.
- Table 3 example: `user@host@example.com` becomes `user\40host@example.com`.
- The 1023-byte limit is not restated here; it comes from RFC 7622 and applies to the
  escaped (wire) form.

## XEP-0045: Multi-User Chat

- **§4.2 Room Types**: <https://xmpp.org/extensions/xep-0045.html#terms-rooms>. An open
  room admits any non-banned entity; a members-only room requires membership.
- **§7.2 Entering a Room**: <https://xmpp.org/extensions/xep-0045.html#enter>
  - Banned: `forbidden` (§7.2.7, `#enter-banned`). Members-only: `registration-required`
    (§7.2.6, `#enter-members`). Nick taken or reserved: `conflict` (§7.2.8,
    `#enter-conflict`).
  - **§7.2.17 Error Conditions**: <https://xmpp.org/extensions/xep-0045.html#enter-errorcodes>.
    No condition covers "this address collides with a local account"; a spec that refuses
    such a join must pick one and say so.
- **§7.4 Sending a Message to All Occupants**: <https://xmpp.org/extensions/xep-0045.html#message>.
  The service rewrites `from` to the occupant JID and reflects the message to every
  occupant. Rocket.Chat members are occupants of a hosted room, so a message they never see
  breaks this.
- **§5.2**: affiliations (member, outcast) are keyed by bare JID; roles by nick.

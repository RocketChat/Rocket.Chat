# What Openfire does

Openfire 5.1 is the peer on the e2e stack (`docker-compose.test.yml`) and a common one in
the field. Its JID handling lives in Tinder (`igniterealtime/Tinder`), its server in
`igniterealtime/Openfire`. Cite both at a pinned commit:

```bash
gh api repos/igniterealtime/Openfire/commits/HEAD --jq .sha
gh api repos/igniterealtime/Tinder/commits/HEAD --jq .sha
gh api "repos/igniterealtime/Openfire/contents/<path>?ref=<sha>" -H 'Accept: application/vnd.github.raw'
```

Line numbers move; look them up at the commit you link, every time.

## Addresses

- **Stanzas from its own clients are stringprepped.** `ClientStanzaHandler.validateJIDs()`
  returns `true`, and Tinder's `Packet(Element, skipValidation)` rebuilds the `to` with
  `new JID(node, domain, resource, skipValidation)` and writes the prepped form back into
  the stanza. A reply to `John.Doe@rc.example` leaves Openfire as `john.doe@rc.example`;
  an escaped `Carol\40Corp.Example` arrives as `carol\40corp.example`.
  Files: `xmppserver/src/main/java/org/jivesoftware/openfire/net/ClientStanzaHandler.java`,
  Tinder `src/main/java/org/xmpp/packet/Packet.java`.
- **Server-to-server validation is configurable** (`ServerStanzaHandler.validateJIDs()`
  returns `!SKIP_JID_VALIDATION`, so it validates by default); component and multiplexer
  handlers skip it. Don't claim Openfire folds "every" address.
- **`JID.nodeprep`** (Tinder `JID.java`) applies Stringprep Nodeprep (which lowercases)
  and throws `IllegalArgumentException` above 1023 bytes after prepping.

## Users

- **Usernames are prepped at creation**: `UserManager.createUser` runs
  `Stringprep.nodeprep`, so two users differing only in case cannot exist, and an
  over-long name is refused up front.
- **Lookups lowercase**: `UserManager.getUser(String)` trims and lowercases the name.
- **LDAP usernames are escaped for JIDs**: `LdapUserProvider.loadUser` unescapes the node
  (`JID.unescapeNode`) for the directory lookup and escapes it again (`JID.escapeNode`)
  for the JID. This is the same split Rocket.Chat's escaping aims for, and a useful
  precedent to cite.
  Files: `xmppserver/src/main/java/org/jivesoftware/openfire/user/UserManager.java`,
  `xmppserver/src/main/java/org/jivesoftware/openfire/ldap/LdapUserProvider.java`.

## Practical consequences for Rocket.Chat

- Every reply from an Openfire user comes back with a lowercase localpart. Any inbound
  lookup that is case-sensitive drops replies to users whose username has a capital.
- Openfire's own users always send from lowercase JIDs, so a remote record stored with
  capitals never matches their traffic.

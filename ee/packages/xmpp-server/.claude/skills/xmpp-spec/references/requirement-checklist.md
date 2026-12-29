# What a requirement must pass

Each `R` in a spec is held to the four rules in `docs/README.md` ("Writing a spec"). One
good and one bad example per rule, from this package's domain.

## 1. Visible from outside the package

A peer, a client, a database query or an event listener can see it. Refactors, module
names and internal state are not requirements.

- Bad: "The router dispatches MUC stanzas to `MucService`."
- Good: "A `groupchat` message to `<room>@<MUC domain>` from a JID that is not an occupant
  is answered with `not-acceptable`."

## 2. Names the case

Who sends what, to whom, in which state. If two engineers could write different tests for
it, it is too broad. Find out by writing the test's name: if that needs a choice the `R`
does not make, such as whether an answer carries the request's id, the `R` names no case.

- Bad: "Presence is relayed."
- Good: "An `unavailable` presence from a remote occupant removes them from the room, is
  broadcast to the remaining remote occupants, and removes their Rocket.Chat subscription."

## 3. Says MUST or SHOULD

MUST is what the code is held to and a test proves. SHOULD is what the code does when
nothing prevents it, and a test may skip when the condition is absent.

- Bad: "The server tries to reconnect."
- Good: "After a connection is lost the server SHOULD reconnect with exponential back-off,
  and MUST stop after the configured number of attempts."

## 4. Cites the standard with a section

When the requirement implements a standard, name the section, so a reviewer can check the
reading. A requirement that is a Rocket.Chat decision rather than a standard says so.

- Bad: "Invitations follow XEP-0045."
- Good: "A remote JID added as a member receives a mediated invitation (XEP-0045 §7.8.2)
  from the room on behalf of the inviter."

## The set leaves no case unsaid

The four rules judge one `R` at a time, so they cannot find an `R` that is missing. For
each piece of state the spec creates, list the events that create, renew or end it,
Rocket.Chat's as well as the standard's: the server stopping, a setting changing, a
lookup failing, a peer answering with an error, one remote entity reaching us through
several sessions, and so on. Do the same for each request the spec answers, such as a
`disco#info` or a probe: what the answer is when the data it depends on cannot be read, such
as the database being unreachable. Every pair is settled by an `R`, an Out of scope entry or
an open question.

- Bad: typing indicators are shown on a chat state and cleared on another chat state, on a
  message and when the setting is turned off; nothing says what happens to them when the
  server stops, so the plan has to stop and ask.
- Good: an `R` or an Out of scope entry says what happens to the indicators shown when the
  server stops.

## Shape

Numbered `R1`, `R2`, … in one list, grouped by bold situation headings, never renumbered.
Several narrow requirements beat one broad one: tests cite them one at a time, and a
defect points at exactly one.

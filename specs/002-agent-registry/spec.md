# Feature Specification: Agent Registry and In-Room Agent Experience

**Feature Branch**: `speckit-base`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "create a new spec, ignoring spec 001". Source: the "Agentic Experience Prototypes" whiteboard, sections A through K.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Create and activate an agent (Priority: P1)

A workspace admin opens Administration › Agents and creates an agent. The admin gives it a name, a username, a description and an owner. The admin then sets where the agent works and who can use it. The admin saves it as a draft or activates it at once.

**Why this priority**: No other story works without an agent. This is the minimum slice.

**Independent Test**: Create an agent, activate it, and check that it appears in the list as Active and has joined its channels.

**Acceptance Scenarios**:

1. **Given** no agents exist, **When** the admin opens the Agents page, **Then** the page shows an empty state with a New agent action.
2. **Given** the create form, **When** the admin types a name, **Then** the system suggests a username from the name.
3. **Given** the username is taken, **When** the admin saves, **Then** the system rejects the save and names the taken username.
4. **Given** a valid form, **When** the admin chooses Save draft, **Then** the agent shows as Draft and joins no channels.
5. **Given** a draft agent with 3 saved channels, **When** the admin activates it, **Then** the agent joins the 3 channels and a toast gives the count.
6. **Given** a draft agent, **When** a user tries to add it to a room through Add users, **Then** the system blocks the action and tells the user to activate the agent first.

---

### User Story 2 - Ask an agent in a room (Priority: P1)

A user mentions an agent in a channel or writes to it in a DM. The agent answers only with content the user, or the whole channel, may see.

**Why this priority**: This is the value the agent delivers to people. Without it, Story 1 has no purpose.

**Independent Test**: As an allowed user, mention an active agent in a channel and in a DM. Check where the reply appears and what content it uses.

**Acceptance Scenarios**:

1. **Given** an allowed user, **When** the user types "@", **Then** the suggestions list the agent with an agent icon.
2. **Given** a blocked user, **When** the user types "@", **Then** the suggestions do not list the agent.
3. **Given** a mention in a channel, **When** the agent replies, **Then** the reply appears in a thread under the mention and carries an AGENT tag.
4. **Given** a DM with the agent, **When** the agent replies, **Then** the reply appears inline and uses only the agent's channels that the user can access.
5. **Given** someone adds the agent to a channel, **When** the add completes, **Then** a system message says that the agent can read messages there and answers only with what everyone there can see.
6. **Given** a channel with agents, **When** a user opens the members list, **Then** agents appear in their own group, and the count shows people and agents separately.

---

### User Story 3 - Approve a sensitive action (Priority: P2)

The agent proposes an action that changes data, posts on someone's behalf, changes permissions or calls an outside service. Only the person who asked can approve it.

**Why this priority**: It keeps the agent from acting with no human decision. Read-only answers work without it.

**Independent Test**: Ask an agent for a sensitive action. Check that only the asker can approve or reject, and check the card after each outcome.

**Acceptance Scenarios**:

1. **Given** a sensitive action, **When** the agent proposes it, **Then** an approval card shows the action, its effect, the asker, who can approve, and the time left.
2. **Given** another user views the card, **When** that user looks at the buttons, **Then** the buttons are disabled with "Only X can act".
3. **Given** the asker approves, **When** the card updates, **Then** it shows who approved and when, and the agent goes ahead.
4. **Given** the asker rejects, **When** the card updates, **Then** it says nothing changed.
5. **Given** nobody acts before expiry, **When** the request expires, **Then** the card shows the expiry time, says nothing changed, and says how to ask again.

---

### User Story 4 - Manage an agent's token (Priority: P2)

The owner or a workspace admin generates, regenerates or revokes the token the agent uses to connect. Each action needs two-factor authentication.

**Why this priority**: The agent can't connect without a token. A leaked token needs a fast way to stop it.

**Independent Test**: Generate a token, regenerate it, and revoke it. Check that the old token stops working each time.

**Acceptance Scenarios**:

1. **Given** the admin generates a token, **When** the admin confirms, **Then** the system asks for two-factor authentication.
2. **Given** the admin passes two-factor authentication, **When** the token is ready, **Then** the system shows the token and user ID once, with a copy action and a warning.
3. **Given** an active token, **When** the admin regenerates it, **Then** the old token stops working at once.
4. **Given** an active token, **When** the admin revokes it, **Then** the agent can't connect, its settings stay, the list shows "No token", and the details offer Generate token.

---

### User Story 5 - Disable or delete an agent (Priority: P2)

An admin stops an agent for a while, or removes it for good.

**Why this priority**: Admins need a kill switch before they trust agents in production rooms.

**Independent Test**: Disable an agent, mention it, then activate it. Then delete it and check that it no longer replies.

**Acceptance Scenarios**:

1. **Given** an active agent, **When** the admin confirms Disable, **Then** the agent stops replying everywhere at once and its pending approvals are cancelled.
2. **Given** a disabled agent, **When** the admin activates it, **Then** it replies again with its old settings.
3. **Given** the delete dialog, **When** the admin types the wrong username, **Then** the system does not delete the agent.
4. **Given** the admin types the username, **When** the delete completes, **Then** the agent's user is deactivated, its token is revoked, and its messages stay in the channels.

---

### User Story 6 - Meet an unavailable agent (Priority: P3)

A user tries to use a disabled agent, or an agent whose owner left. The user learns why it doesn't reply and whom to ask.

**Why this priority**: Without it, users see silence and file support tickets. The core flows work without it.

**Independent Test**: Disable an agent and deactivate the owner of another. Mention each one and open a DM with each one.

**Acceptance Scenarios**:

1. **Given** a disabled agent, **When** a user types "@", **Then** the agent shows greyed out with "Disabled · can't reply".
2. **Given** a disabled agent, **When** a user mentions it, **Then** only that user sees a note that tells them to ask the owner or a workspace admin.
3. **Given** a DM with a disabled agent, **When** the user opens it, **Then** the history shows and the composer is locked with the same advice.
4. **Given** the owner's account is deactivated, **When** the deactivation completes, **Then** the agent is disabled and flagged "No owner".
5. **Given** an agent with no owner, **When** a user mentions it, **Then** only that user sees that a workspace admin must assign a new owner.
6. **Given** an agent with no owner, **When** a workspace admin assigns an owner, **Then** the "No owner" flag clears and the agent stays Disabled until someone activates it.

---

### User Story 7 - Notice pending approvals elsewhere (Priority: P4, nice to have)

A user works in another room while an approval waits for them. The user sees that it waits and can jump to it.

**Why this priority**: The board marks it as "nice to have". It moves to the next phase if it isn't viable.

**Independent Test**: Trigger an approval, switch rooms, and check the badge, the banner and the notification.

**Acceptance Scenarios**:

1. **Given** an approval waits for the user, **When** the user is in another room, **Then** the sidebar shows a badge on the room with the request, and a banner offers Review.
2. **Given** the user is away, **When** an approval arrives, **Then** the user gets a desktop notification.
3. **Given** the approval is approved or expires, **When** the state changes, **Then** the badge and the banner clear.

---

### Edge Cases

- An agent's owner is deactivated while an approval is pending. The agent is disabled, so the pending approval is cancelled (FR-034, FR-060).
- An admin regenerates a token while the agent is mid-reply. The old token stops at once, and the reply in progress fails.
- An agent works in "DMs only". The channel picker is read-only and the agent joins no channels.
- A user loses access to the agent after asking it something. The user sees in the info panel that they can't use the agent.
- An admin removes a channel from an active agent. [Assumption: the agent leaves the channel.]
- Two agents get the same suggested username. The second save fails with the taken-username error.

## Requirements *(mandatory)*

### Functional Requirements

**Admin list**

- **FR-001**: System MUST provide an Agents page in Administration, below Users, marked Beta.
- **FR-002**: When no agents exist, the page MUST show an empty state with a New agent action. It MUST say that an agent stays hidden until someone activates it.
- **FR-003**: The list MUST show each agent's name, username, status, scope, owner and actions.
- **FR-004**: Status MUST be Active, Draft or Disabled. The list MUST flag agents with "No owner" and with "No token".
- **FR-005**: Users MUST be able to search by name or username and filter by status and by owner.
- **FR-006**: Users MUST be able to sort by most recently updated, by name, or by status.
- **FR-007**: The page MUST show the total number of agents and the number of active agents.
- **FR-008**: Each row MUST offer Edit, Delete, and Activate or Disable by status.

**Create an agent**

- **FR-009**: Users MUST be able to create an agent with an avatar, name, username, description and owner.
- **FR-010**: System MUST suggest a username from the name until the user edits the username.
- **FR-011**: Usernames MUST be unique. System MUST reject a taken username and name it in the error.
- **FR-012**: The username MUST NOT change after creation. The details view MUST show it as locked.
- **FR-013**: The description MUST accept up to 200 characters. The info panel MUST show it.
- **FR-014**: The owner MUST default to the creator.
- **FR-015**: The form MUST offer Cancel, Save draft and Activate on both the Details tab and the Access tab.
- **FR-016**: System MUST block a save with invalid fields and return the user to the field that needs a fix.
- **FR-017**: Only the owner and workspace admins MUST see a draft agent.
- **FR-018**: A toast MUST confirm a draft save, and another toast MUST confirm an activation.

**Access**

- **FR-019**: Users MUST be able to set where the agent works: DMs only, Channels and DMs, or Channels only.
- **FR-020**: Users MUST be able to pick channels when the agent may work in channels.
- **FR-021**: Users MUST be able to set who can use the agent in two inputs: Roles, the workspace roles whose holders qualify, and Users, the people added to the agent's own role. System MUST create a role for each agent and MUST always grant it access. Picking the `user` role MUST open the agent to everyone who holds it. The owner MUST always qualify. Only human users MUST qualify: agents, bots and app users never do. A picked role MUST apply to the guests who hold it.
- **FR-022**: Only the owner or a workspace admin MUST be able to change who can use the agent. Only the agent's own screen MUST change who holds the agent's role. That role MUST hold no permissions.
- **FR-023**: Only workspace admins MUST be able to create agents. The owner and workspace admins MUST be able to edit, activate, disable and delete an agent and manage its token.
- **FR-024**: In a DM, the agent MUST answer only from its own channels that the asker can access.
- **FR-025**: In a channel, the agent MUST answer only from content that every member of that channel can see.
- **FR-026**: Users MUST be able to edit the access of an existing agent and save the changes.

**Details and token**

- **FR-027**: The details view MUST show the username, description, owner, creation date, creator and token.
- **FR-028**: System MUST require two-factor authentication for every token action: generate, regenerate and revoke. This includes the first token, issued at Save draft or Activate.
- **FR-029**: System MUST show the token and the user ID once, with a copy action and a warning that they won't show again.
- **FR-030**: The token row MUST show the name, the creation date and the last characters of the token. It MUST offer Regenerate and Revoke.
- **FR-031**: Regenerate MUST ask for confirmation and then two-factor authentication. The old token MUST stop working at once.
- **FR-032**: Revoke MUST ask for confirmation and then two-factor authentication. The agent MUST NOT connect after revoke, and System MUST keep its settings.
- **FR-033**: A draft agent's token MUST work only after activation.

**Disable, activate, delete**

- **FR-034**: Disable MUST ask for confirmation. The agent MUST stop replying at once in every channel and DM, and its pending approvals MUST be cancelled.
- **FR-035**: Disable MUST keep the agent's settings, access and token.
- **FR-036**: Activate MUST bring a disabled agent back with its old settings, and a toast MUST confirm it.
- **FR-037**: Delete MUST require the user to type the agent's username.
- **FR-038**: Delete MUST deactivate the agent's user, revoke its token, and stop its replies. Its messages MUST stay in the channels.
- **FR-039**: Delete MUST NOT be reversible, and a toast MUST confirm it.

**Draft agents and channels**

- **FR-040**: System MUST save a draft agent's channels, but the agent MUST NOT join them.
- **FR-041**: System MUST block adding a draft agent through Add users, with a message to activate it in Administration › Agents first.
- **FR-042**: On activation, the agent MUST join its saved channels, and a toast MUST give the number of channels.

**In rooms**

- **FR-043**: Allowed users MUST see the agent in @mention suggestions with an agent icon. Blocked users MUST NOT see it.
- **FR-044**: Agent messages MUST carry an AGENT tag.
- **FR-045**: In a channel, the agent MUST reply in a thread under the mention. In a DM, it MUST reply inline.
- **FR-046**: When someone adds an agent to a channel, System MUST post a system message. The message MUST say what the agent can read and what it answers with, and link to "What can this agent do?".
- **FR-047**: The members list MUST show agents in their own group with a count, and the header MUST count people and agents separately.
- **FR-048**: The members filter MUST offer All, Online, Agents and People.
- **FR-049**: The info panel MUST show the description, owner, the date added, who added it, and the sensitive-actions policy with its list of actions. It MUST offer "Report a problem".
- **FR-050**: A user without access MUST see in the info panel that they can't use the agent and which channels it still reads.

**Approvals**

- **FR-051**: Before a sensitive action, the agent MUST ask the asker for approval. Sensitive actions are: change data, post on someone's behalf, change permissions, and call outside services.
- **FR-052**: The approval card MUST show the action, its effect, the asker, who can approve, and the time left before expiry.
- **FR-053**: Only the asker MUST be able to approve or reject. Other users MUST see disabled buttons with "Only X can act".
- **FR-054**: On approve, the card MUST show who approved and when, and the agent MUST go ahead.
- **FR-055**: On reject, the card MUST say that nothing changed.
- **FR-056**: On expiry, the card MUST show the expiry time, say that nothing changed, and say how to ask again.

**Unavailable agents**

- **FR-057**: Suggestions MUST show a disabled agent greyed out with "Disabled · can't reply".
- **FR-058**: When someone mentions a disabled agent, only that person MUST see a note to ask the owner or a workspace admin.
- **FR-059**: A DM with a disabled agent MUST keep its history, and its composer MUST be locked with the same advice.
- **FR-060**: When the owner's account is deactivated, System MUST disable the agent and flag it "No owner". The owner's name MUST show struck through.
- **FR-061**: When someone mentions an agent with no owner, only that person MUST see that a workspace admin must assign a new owner.
- **FR-062**: The details of an agent with no owner MUST show a "No active owner" callout with Assign owner.
- **FR-063**: Assigning a new owner MUST clear the "No owner" flag and give the new owner the owner's rights. The agent MUST stay Disabled. System MUST NOT restore its earlier status.
- **FR-063a**: Activate MUST require an active owner. System MUST reject the activation of an agent flagged "No owner".

**Pending approvals elsewhere (nice to have)**

- **FR-064**: The sidebar MUST show a badge on a room with an approval that waits for the user.
- **FR-065**: Other rooms MUST show a banner with the pending request and a Review shortcut.
- **FR-066**: System MUST send a desktop notification when the user is away. Mobile notifications are out of scope.
- **FR-067**: The thread line MUST say "Waiting for your approval".
- **FR-068**: The badge and the banner MUST clear on approve, reject or expiry. A toast MUST confirm an approval.

### Key Entities

- **Agent**: a non-human member of the workspace. It has a name, username, avatar, description, status, owner, creator and creation date.
- **Agent token**: the credential the agent uses to connect. One per agent, with a name, creation date, last characters and a revoked state.
- **Access policy**: where the agent works (DMs, channels or both), its channel list, and the roles whose holders can use it.
- **Approval request**: a proposed sensitive action. It has the action, its effect, the asker, an expiry and a state: pending, approved, rejected or expired.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An admin creates and activates an agent in under 3 minutes on the first try.
- **SC-002**: After Disable, Delete, Regenerate or Revoke, the agent sends no further reply within 5 seconds.
- **SC-003**: In tests, 100% of agent answers in a channel use only content every member of that channel can see.
- **SC-004**: In tests, 100% of sensitive actions run only after the asker approves them.
- **SC-005**: 90% of users who meet an unavailable agent know whom to ask, without a support ticket.
- **SC-006**: A token shows in full exactly once, and the system never shows it in full again.

## Assumptions

- Only workspace admins open Administration › Agents in this version. How an owner who is not a workspace admin reaches their agents is deferred.
- The platform's existing two-factor authentication handles the token checks. This feature adds no new second factor.
- Agent admins, a role between the owner and workspace admins, are out of scope for this version.
- An approval expires 10 minutes after the request.
- The token row shows the last 6 characters of the token.
- Removing a channel from an active agent makes the agent leave that channel.
- The board says "token revoked" and "credentials wiped" for a delete. This spec treats them as the same effect.
- The feature is an Enterprise feature, as the prototypes show.
- Mobile notifications for pending approvals are out of scope.

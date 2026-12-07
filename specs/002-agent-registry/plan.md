# Implementation Plan: Agent Registry and In-Room Agent Experience

**Branch**: `002-agent-registry` | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-agent-registry/spec.md`

**Scope of this round**: the data model only. It compares two ways to store an agent:
embed it in the user document, or keep it in an `agents` collection.
Contracts, UI, the reply pipeline and `quickstart.md` come in a later round.

## Summary

An agent is a user with `type: 'agent'`. The user exists from Save draft, to reserve the
username and hold the token. Access is a required list of role ids, `accessRoles`, with a
per-agent `agent:<username>` role offered by default (confirmed). The agent-only fields sit
in a `user.agent` subdocument (confirmed). Approval requests go in their own
collection. See [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript, Node 22

**Primary Dependencies**: Meteor app (`apps/meteor`), `@rocket.chat/models`, `@rocket.chat/core-typings`, `@rocket.chat/model-typings`

**Storage**: MongoDB. Existing `users` collection; new `rocketchat_agent_approvals` collection; one custom role per agent in `rocketchat_roles`.

**Testing**: Mocha and Jest unit specs with `mockModel`; Playwright E2E for the admin flows.

**Target Platform**: Rocket.Chat server, Enterprise edition.

**Project Type**: Web application inside the monorepo.

**Performance Goals**: The agent stops replying within 5 seconds of Disable, Delete, Regenerate or Revoke (SC-002).

**Constraints**: No growth of the user document on the hot path. No model calls another model.

**Scale/Scope**: No list grows with the user count. `channelIds` and `accessRoles` grow only by admin choice.

## Constitution Check

*Before research*

| Principle | Status |
|-----------|--------|
| I. One concern per change | Pass. The data model is one step; it lands before the features that use it. |
| II. Named model methods | Pass. New named methods on `Users` and `Roles`; a new `AgentApprovals` model. |
| III. Tests prove the change | Pass. Each model method and each state transition gets a spec. |
| IV. Views isolated | Not in scope this round. |
| V. Comments state intent | Pass. The option comparison lives in `research.md`, later in `docs/features/`. |
| VI. Validated contracts | Not in scope this round. |

*After design*: unchanged. The service writes the user, then the role, and removes deleted
roles from agents. Each step is a named model method (Principle II).

## Project Structure

### Documentation (this feature)

```text
specs/002-agent-registry/
├── plan.md
├── research.md      # Access through roles; placement options; points to decide
├── data-model.md    # Entities, access rules, indexes, state transitions
├── contracts/       # Later round
└── quickstart.md    # Later round
```

### Source Code (repository root)

```text
packages/core-typings/src/IUser.ts              # agent subdocument, IAgentUser
packages/core-typings/src/IAgentApproval.ts
packages/model-typings/src/models/IUsersModel.ts
packages/model-typings/src/models/IAgentApprovalsModel.ts
packages/models/src/models/Users.ts             # agent methods and partial indexes
packages/models/src/models/AgentApprovals.ts
```

**Structure Decision**: Typings and models follow the existing per-model layout.
The service location waits for the next round.

## Complexity Tracking

No violations.

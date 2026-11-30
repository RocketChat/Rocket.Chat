# Spec Delta

## Purpose

Defines the kinds of user identity in a workspace (a human user, a bot operated by an external script, an app user owned by an Apps-Engine app) and the platform rules that differ by kind, so every part of the product treats a kind the same way.

## ADDED Requirements

### Requirement: Every user has exactly one persona kind
The system SHALL classify every user as exactly one kind: `user`, `bot` or `app`. A user whose stored kind is missing or is not one of these values SHALL be treated as `user` for seat counting.

#### Scenario: Unknown stored kind counts as a human for seats
- **GIVEN** an active user whose stored kind is a value outside `user`, `bot` and `app`
- **WHEN** the workspace counts its active seats
- **THEN** the user consumes a seat

#### Scenario: Apps-Engine user types map onto persona kinds
- **WHEN** an Apps-Engine app reads a user whose kind is `user`, `bot` or `app`
- **THEN** the app receives the matching `UserType` value `USER`, `BOT` or `APP`

### Requirement: Bot and app users do not consume seats
Active users of kind `bot` or `app` SHALL NOT count toward the active-user seat total. Guests, federated users and remote users stay excluded as today.

#### Scenario: A bot-kind user is created
- **GIVEN** a workspace at its active-user license limit
- **WHEN** a user of kind `bot` is created
- **THEN** the creation succeeds and the active seat count does not change

#### Scenario: A user with the bot role but kind user
- **GIVEN** an active user of kind `user` that holds the `bot` role
- **WHEN** the workspace counts its active seats
- **THEN** the user consumes a seat

### Requirement: Leaving a seat-free kind re-checks the license
When a user changes from kind `bot` or `app` to a kind that consumes a seat, the system SHALL apply the active-user license limit as for a new active user.

#### Scenario: A bot becomes a human user at the limit
- **GIVEN** a workspace at its active-user license limit and an active user of kind `bot`
- **WHEN** an update changes that user's kind to `user`
- **THEN** the update fails with `error-license-user-limit-reached`

### Requirement: App users are not counted as guests
Active users of kind `app` SHALL NOT count toward the guest total, even when their only role is `guest`.

#### Scenario: An app user with only the guest role
- **GIVEN** an active user of kind `app` whose only role is `guest`
- **WHEN** the workspace counts its active guests
- **THEN** the user is not counted

### Requirement: App users cannot log in
The system SHALL reject every login attempt for a user of kind `app` with `error-app-user-is-not-allowed-to-login`. Users of kind `user` and `bot` SHALL keep their current login methods.

#### Scenario: Login as an app user
- **WHEN** a client attempts to log in as a user of kind `app`
- **THEN** the login fails with `error-app-user-is-not-allowed-to-login`

#### Scenario: Login as a bot user
- **WHEN** a client logs in as an active user of kind `bot` with valid credentials
- **THEN** the login succeeds

### Requirement: App users bypass room membership checks
A user of kind `app` SHALL be able to send a message, upload a file and start a discussion in a room without being a member of it. Users of other kinds SHALL pass the room access check.

#### Scenario: An app posts to a room it has not joined
- **GIVEN** a room in which the app user has no subscription
- **WHEN** the app sends a message to that room
- **THEN** the message is delivered

#### Scenario: A bot posts to a room it cannot access
- **GIVEN** a private room in which a user of kind `bot` has no access
- **WHEN** the bot sends a message to that room
- **THEN** the send fails with `error-not-allowed`

### Requirement: Automated users keep their status without a connection
When a user with no live connection sets an active status, a user of kind `bot` or `app`, or a user holding the `bot` role, SHALL get its declared default status. A user of kind `user` without the `bot` role SHALL get offline. Other presence transitions SHALL stay the same for every kind.

#### Scenario: A bot without a connection sets its status
- **GIVEN** a user of kind `bot` with no live connection and the declared default status online
- **WHEN** the bot sets an active status
- **THEN** its status is online

#### Scenario: A human without a connection sets a status
- **GIVEN** a user of kind `user` without the `bot` role and with no live connection
- **WHEN** the user sets an active status
- **THEN** the user's status is offline

### Requirement: App users are hidden from user autocomplete
The users autocomplete SHALL list only active users of kind `user` or `bot`.

#### Scenario: Search matches an app user
- **GIVEN** an app user whose username matches the search term
- **WHEN** a client requests users autocomplete with that term
- **THEN** the app user is not in the results

### Requirement: Admins cannot delete app users
The admin user deletion SHALL reject a user of kind `app` with `error-cannot-delete-app-user`. An app user SHALL be deleted only when its app is uninstalled.

#### Scenario: Admin deletes an app user
- **WHEN** an admin deletes a user of kind `app`
- **THEN** the deletion fails with `error-cannot-delete-app-user`

### Requirement: Automated users are never shown as Pending
The admin Users table SHALL NOT show the "Pending" status for a user of kind `bot` or `app` that has never logged in.

#### Scenario: A bot that never logged in
- **GIVEN** an active user of kind `bot` with no recorded login
- **WHEN** an admin opens the Users table
- **THEN** the row does not show "Pending"

### Requirement: Automated users are excluded from Exchange mailbox sync
The Exchange calendar sync SHALL NOT select users of kind `bot` or `app` as mailbox candidates.

#### Scenario: Sync runs over a workspace with bots
- **GIVEN** an active user of kind `bot` with a verified email
- **WHEN** the Exchange sync lists mailbox candidates
- **THEN** the bot is not a candidate

### Requirement: App users are excluded from DM reactivation and service statistics
Users of kind `app` SHALL be skipped when direct messages are reactivated for reactivated users. They SHALL also be left out of the per-login-service active user statistics. The statistics SHALL report the number of `app` users as `appUsers`.

#### Scenario: Statistics are collected
- **GIVEN** a workspace with two installed apps
- **WHEN** the statistics are generated
- **THEN** `appUsers` is 2 and no app user appears in a per-service active count

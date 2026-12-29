# Login pipeline

Logins and the account methods of the monolith run through `@rocket.chat/accounts` (`packages/accounts`);
`POST /v1/logout` and `POST /v1/users.removeOtherTokens` remove login tokens through the `Users` model directly.
The package imports neither Meteor nor the app: callers hand it a login context with the login expiration, the error
handler and the store of connection tokens (`apps/meteor/server/lib/auth/login/loginContext.ts`).

## How a login runs

1. **Handlers** (`handlers.ts`): each login handler is asked in registration order whether the options are its own; the
   first answer wins. The order is `resume`, `password`, `iframe`, `login-token`, `ldap`, `saml`, `totp`, `apple`,
   `cas`. A handler that throws gives a failed attempt, not a failed request.
2. **Validators** (`loginHooks.ts`): every validator judges the attempt, allowed or not, and the last error wins. The
   app's validator (`server/lib/auth/startup.ts`) checks IP and user lockouts, the user's state and email verification.
3. **Login**: the user gets a login token, unless the login resumed one; the connection keeps its hash, and is closed once
   the user no longer holds it.
4. **Callbacks**: `onLogin` after a login, `onLoginFailure` after a failure. One that throws is reported and changes nothing.

`resetPassword` and `verifyEmail` run the same steps with their own check in place of the handlers, and log the user in.
Even malformed arguments count as a failed attempt there. `createUser` always answers "Signups forbidden": accounts are
created over REST.

## Who calls it

| Caller | Enters through |
| --- | --- |
| `POST /api/v1/login`, and `login`/`logout` on the DDP server | `loginMethod` and `logoutMethod`, directly |
| `POST /api/v1/users.resetPassword` | `resetPasswordMethod`, directly; it also closes the user's open connections, which the method does not |
| `method.call`, `method.callAnon`, ddp-streamer's forwarded methods, and the other account methods on the DDP server | the method of that name, which `login/methods.ts` registers with `registerUntracedMethod`: its arguments carry credentials, so calls are not traced, timed or logged |

Only `login`, `logout` and `resetPassword` are registered by default. The deprecated `verifyEmail`, `createUser`,
`changePassword`, `forgotPassword`, `getNewToken`, `removeOtherTokens` and `logoutAllClients` are registered only when
`ENABLE_DEPRECATED_ACCOUNT_METHODS` is `true` or `yes`, until their removal in 10.0.0; otherwise a call answers 404.

account-service logs ddp-streamer sessions in on its own and is not part of this pipeline.

## Token lifetimes

| Token | Lifetime |
| --- | --- |
| Login | `Accounts_LoginExpiration` |
| Password reset | 3 days |
| Enrollment | 30 days |
| Email verification | 3 days |

Expired login, reset and enrollment tokens are refused when used. `POST /v1/users.verifyEmail` does not check the age of its
token, so an expired one works until it is removed. Expired tokens of every kind are removed every 10 minutes
(`expireTokens.ts`); a kind that fails to be removed is reported and does not hold back the others.

## Differences from Meteor's accounts

- Emails and usernames are trimmed, then matched ignoring case.
- Only bcrypt password hashes are read; a user with only an argon2 hash has no password.
- A callback that rejects never fails a login nor replaces its error.
- A logout that can't remove the token from the user fails and leaves the connection logged in.

# ADR 0014 — Temporal is the preferred date and time API

- **Status:** accepted
- **Date:** 2026-12
- **Scope:** the server (`apps/meteor/server/**`, `apps/meteor/ee/server/**`, `ee/apps/**`, `ee/packages/**`), the
  web client (`apps/meteor/client/**`), code shared between them (`apps/meteor/lib/**`, the `private` packages), the
  React Native app, and their tests. Packages published to npm are the exception, covered in *Published packages*
  below.

## Decision

New date and time code uses the [Temporal API](https://tc39.es/proposal-temporal/docs/). `Date`, `moment`,
`moment-timezone` and `date-fns` are not used for new date logic. Where the runtime has no native Temporal, the app
installs [`temporal-polyfill`](https://github.com/fullcalendar/temporal-polyfill) as the global `Temporal` before any
code uses it (see *Runtimes without Temporal*).

- **Pick the type for what the value means.**
  - `Temporal.Instant` is an exact point in time: a message's `ts`, an expiry, a cron firing.
  - `Temporal.ZonedDateTime` is a wall-clock time in an IANA time zone: business hours, a day's boundaries in a
    report's zone.
  - `Temporal.PlainDate`, `PlainTime` and `PlainYearMonth` are calendar values with no zone: a report's date range,
    an opening time, a billing month.
  - `Temporal.Duration` is a length of time.
- **Day and month arithmetic goes through `ZonedDateTime` or `PlainDate`**, never through `86_400_000`-millisecond steps,
  `setDate`, or `setHours`. A day in a time zone with DST is 23 or 25 hours long twice a year.
- **`Date` stays at the boundaries.** Mongo stores `Date`, and so do the REST payloads and the libraries that expect one.
  Convert where the value crosses the boundary: `date.toTemporalInstant()` going in, and
  `new Date(instant.epochMilliseconds)` coming out. Models keep their `Date` fields.
- **Formatting for people goes through `Intl`:** `Intl.DateTimeFormat` with a `timeZone`, or a Temporal value's
  `toLocaleString`. Machine formats use the Temporal value's `toString()`. Don't hand-build date strings.
- **Time-zone IDs come from `@rocket.chat/tools`.** Temporal keeps the ID it is given, so `Asia/Calcutta` stays
  `Asia/Calcutta`, and `Intl.supportedValuesOf('timeZone')` still lists legacy names. `canonicalizeTimezone`,
  `guessTimezone` and `guessTimezoneFromOffset` map them to the current names. Compare zones with
  `ZonedDateTime.prototype.equals`, which treats aliases as the same zone, not by comparing ID strings.
- **TypeScript:** a package whose `lib` doesn't already include `esnext` adds `"esnext.temporal"`.
  `packages/tsconfig/server.json` sets `es2023`, so packages that extend it need the addition, as `packages/tools` did.
  `packages/tsconfig/client.json` already includes `esnext`. Code uses the global `Temporal` and its built-in types,
  never an import from the polyfill.
- **Existing code changes when it is touched.** A change that fixes or rewrites date logic moves that logic to Temporal
  in the same change. Nothing is rewritten in bulk.

## Why

- **It is built in where most of the code runs.** The repository pins Node 26.15.0 (`engines`, Volta, both
  Dockerfiles), Meteor 3.6.3 runs on the same Node, and Jest's `node` and `jsdom` environments have Temporal too. So
  do Chrome and Edge 144+ and Firefox 139+. There it takes no dependency and uses the runtime's ICU time-zone data;
  `moment-timezone` carries its own copy of that data.
- **One API on both sides.** With the polyfill, the server, the web client and the React Native app write date logic
  the same way, and shared code doesn't need a second implementation for the client.
- **The types say what a value is.** Most date bugs in this codebase confuse exact time with wall-clock time, or a fixed
  UTC offset with a time zone. `Date` can't tell those apart, and `moment` lets either one stand in for the other.
  Temporal has a separate type for each, and won't silently convert between them.
- **It replaces libraries that are frozen or need add-ons.** `moment` is in maintenance mode. `date-fns` needs an
  add-on (`@date-fns/tz`) for time zones.
- **The first migration found real bugs.** `getTimezone` in `apps/meteor/server/lib/utils/lib` searched for zones by
  formatting the offset as `+HH:00`. An offset of `5.5` (India) became `+05.5:00`, matched nothing, and the report fell
  back to the server's zone. An offset of `0` counted as missing. Both were fixed by moving it to the Temporal-based
  helpers in `@rocket.chat/tools`.

### Alternatives rejected

- **Keep `moment` and `moment-timezone`.** No new features, its own time-zone data to keep current, and a mutable API
  that makes it easy to change a shared value by accident.
- **Standardise on `date-fns` and `date-fns-tz`, or on Luxon.** Two more dependencies on the server to do what the
  runtime already does, plus a migration away from them later.
- **Temporal on the server only, until every client runtime has it.** Until Safari, the older browsers in `defaults`
  and Hermes all ship it, the client would keep writing `date-fns` code that needs migrating later, and shared code
  would need two implementations in the meantime.
- **`@js-temporal/polyfill`,** the reference implementation. It comes to 47 kB minified and gzipped, against
  `temporal-polyfill`'s 20 kB (both measured with esbuild, version 0.5.1 against 1.0.9).
- **Always bundle the polyfill in the web client.** Every browser would download 20 kB, including the ones that have
  Temporal natively.

## Runtimes without Temporal

Safari and iOS Safari up to 27.2, Chrome 109, Samsung Internet and Opera Mini are in the web client's browserslist
`defaults` and lack Temporal. So does Hermes, which runs the React Native app.

- **Web client:** `apps/meteor/client/main.ts` loads `temporal-polyfill/global` with a dynamic import, only when
  `'Temporal' in globalThis` is false, and waits for it before it imports `./meteor/login` and `./startup`.
  - Browsers with native Temporal download nothing.
  - The others fetch one chunk of about 20 kB before login.
  - The modules `main.ts` imports statically (`./meteor/startup`, `./lib/sdk/ddpSdk`, `./serviceWorker`) run before
    the polyfill arrives, so they and everything they import must not use Temporal when they load.
- **React Native:** the app's entry imports `temporal-polyfill/global` first. Metro bundles it unconditionally, and the
  polyfill installs itself only where native Temporal is missing.
- **Calendars:** the default polyfill entry supports only the ISO and Gregorian calendars. Code formats dates for
  people through `Intl`, which handles the other calendars itself, so it doesn't need Temporal's `withCalendar`.
- **Storybook and tests:** Storybook runs in the developer's browser, so its preview installs the polyfill the same
  way as the web client. Jest and `node:test` run on Node and need nothing.

## Published packages

Packages published to npm (those without `"private": true`) run in other people's apps and pages. That covers
Fuselage and its family, `ui-kit`, `ui-preview`, `api-client`, `ddp-client`, and the Livechat widget, which runs on
customers' websites. They don't use Temporal:

- Installing a global polyfill in someone else's page or app isn't theirs to do.
- Bundling a local copy costs every consumer 20 kB, which is too much for the widget in particular.
- Requiring consumers to provide `Temporal` would be a breaking change.

They keep `date-fns` and `Intl` until the runtimes their consumers target have native Temporal. `@rocket.chat/tools`
is private, but a published package can't import a Temporal-based function from it either.

## Consequences

- **No new imports of `moment`, `moment-timezone` or `date-fns`** outside the published packages. Review enforces
  this; there's no lint rule yet.
- **Until the polyfill is in `main.ts` and the React Native entry, client code can't use Temporal.** Server code and
  server-only functions can use it now.
- **Two implementations run in production.** Browsers with native Temporal use it; Safari and Hermes use the polyfill.
  It aims for spec compliance, but a bug could appear only in Safari. E2E runs on Chromium, which has native Temporal,
  so CI doesn't exercise the polyfill. Unit tests that need to cover it can import
  `temporal-polyfill/implementation`, which never uses the native API.
- **Some `moment` uses have to stay for now:**
  - `Message_DateFormat` and `Message_TimeAndDateFormat` are moment format strings that admins write. The PDF and
    email transcripts and the device-management emails format with them. They keep `moment` until something
    translates those strings into `Intl` options.
  - `packages/agenda` passes `moment` values to the `cron` library.
  - The Smarsh time-zone setting lists `moment.tz.names()`. That list includes legacy IDs that `Intl` leaves out, so
    switching it could hide a saved value.
- **The user's offset limits what Temporal can fix.** A user only has a numeric `utcOffset`, which goes stale when DST
  starts or ends. Temporal accepts it as a fixed-offset zone (`'+05:30'`), but that gives the same answer as the old
  arithmetic. A user's own day boundaries are only right across DST once users store an IANA zone.
- **Plain timestamp comparisons stay simple.** Code that only compares two instants, or adds a fixed duration to
  `Date.now()` for a Mongo query, can stay on `Date` until it is touched for another reason. Temporal adds nothing there.

## Open questions

- **Enforcement:** a lint rule that rejects `moment`, `moment-timezone` and `date-fns` imports outside the published
  packages, and Temporal inside them.
- **Polyfill coverage in CI:** a WebKit project in the Playwright suite, or rely on unit tests against
  `temporal-polyfill/implementation`.

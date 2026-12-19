---
"@rocket.chat/meteor": patch
"@rocket.chat/rest-typings": patch
---

Aligns `groups.history` with its sibling endpoints `channels.history` and the DM history endpoint, which it had silently diverged from:

- `showThreadMessages` now defaults to `false` (was `true`), matching the other history endpoints and the documented default, so the same call returns the same messages regardless of room type. The query parameter is now also constrained to `'true' | 'false'`.
- Pagination now goes through the shared `getPaginationItems` helper instead of a hand-rolled `parseInt`, so the admin `API_Upper_Count_Limit` cap and the standard default page size apply to `groups.history` the way they already do on every other endpoint (previously a client could request an arbitrarily large `count`).

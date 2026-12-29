# Documenting an endpoint

The API document served at `/api/docs/json` is generated from the route options. What a route says about
itself there is what integrators and agents read, so it lives next to the code it describes and changes with it.

## What a route declares

| Option | Required | What it holds |
| --- | --- | --- |
| `summary` | yes | A title, in title case: `Archive Channel`. |
| `tags` | yes | The group or groups the route belongs to, from `ApiTag` (`apps/meteor/server/api/tags.ts`). |
| `description` | no | What the route does, who may call it, and its changelog. Markdown. |
| `params` | no | What each path parameter means, declared with `documentedParameters` (`apps/meteor/server/api/lib/documentedParameters.ts`). |
| `querySchema` | no | The query parameters of a route that does not validate its query, also declared with `documentedParameters`. |
| `examples` | no | Request and response payloads, as a single example or as named scenarios. |

The type of `API.v1.get/post/put/delete` rejects a route without a `summary` or with a tag that is not in
`ApiTag`. A new group is added to `ApiTag` on purpose, not to make a typo compile.

When a route validates its query or body, each parameter is described by the `description` of its property in that
schema. Several routes can share a schema, so the description has to be true for all of them. Do not add a
`querySchema` to such a route: it would replace the validated schema in the document.

Options declared apart from the call (an object shared by `dm.*` and `im.*`, for example) declare their tags
`as const`, so they keep their literal type.

## Keeping the changelog

A `description` ends with a `### Changelog` table. When a change alters what a caller of the endpoint sees, add
a row to it in the same commit:

```md
### Changelog
| Version | Description |
| ------- | ----------- |
| 9.2.0   | Requires the `view-room-administration` permission. |
| 8.0.0   | Added |
```

- **What counts:** a parameter added, removed or made required; a response field added, removed or changed;
  a new permission, license or status code; a deprecation. A refactor that changes none of these does not.
- **Version:** the release the change ships in, which is the `version` of `apps/meteor/package.json` without
  the `-develop` suffix.
- **Order:** newest first.
- **A new endpoint** starts its table with a single `Added` row.

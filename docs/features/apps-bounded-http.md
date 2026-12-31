# Bounded HTTP responses for Apps

An App fetching a binary asset can set a byte budget before the response is converted to text or JSON. Use a host and runtime that implement this option. Older hosts may ignore unknown fields; the SDK type alone is not a capability check.

```ts
const response = await http.get(url, {
    maxResponseBytes: 65536,
    redirect: 'error',
    encoding: null,
    timeout: 5000,
    ssrfValidation: true,
});
```

A positive safe integer `maxResponseBytes` selects identity encoding and rejects all 3xx responses without following them. `redirect: 'error'` is implicit and requires a byte limit. The limit applies to success and error bodies even without a reliable Content-Length. The timeout in milliseconds covers destination validation through body completion. With `encoding: null`, check that the runtime content is a Buffer before use.

The limit counts response entity bytes, not headers, network overhead, read-ahead, copies during serialization or decoded image memory. Apply separate limits to concurrent requests, request bodies and subsequent processing. The option does not change destination permissions. Failure to read a response does not imply a write was not delivered. Do not retry non-idempotent operations on that assumption.

Requests without either option keep their existing behavior.

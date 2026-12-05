# Issue #44093: Transform stream high-water mark

## Issue

The TODO in Rocket.Chat's patched `@bundled-es-modules/glob` dependency points
to a Node stream backpressure edge case. The bundled `writeOrBuffer` computes
whether a write needs draining before it calls `_write`. A synchronous `_write`
callback can consume the pending chunk before `writeOrBuffer` returns, leaving
the caller with a stale backpressure result.

The issue is especially visible for a Transform stream with a writable
high-water mark of zero: any temporarily buffered chunk crosses the threshold,
even if a synchronous `_write` completes immediately.

## Why it matters

A high-water mark controls when `write()` signals backpressure. A stale
`false` result can make a producer wait for `drain` unnecessarily and reduce
throughput for synchronous streams.

## Proposed investigation and fix

Port the current Node writable-stream accounting behavior: invoke or buffer
the write first, then compute the return value and set `needDrain` from the
remaining buffered length. Treat an empty buffer as not backpressured, including
when the high-water mark is zero. This preserves backpressure for asynchronous
writes while avoiding a stale `false` result after synchronous completion.

Regression coverage should distinguish synchronous from asynchronous
`_write` completion and verify `write()` return values, `writableNeedDrain`,
and `drain` behavior.

## Implementation and verification

The bundled `writeOrBuffer` implementation now computes backpressure after
calling `_write` and treats an empty buffer as writable, matching Node's current
stream implementation.

Focused checks against the patched function confirm that a synchronous
zero-HWM write no longer returns a stale `false`, while an asynchronous write
still returns `false` and marks `needDrain`. The same synchronous/asynchronous
behavior was confirmed against Node 24.15.0. Yarn 4.18.1 successfully resolved
the updated patch and lockfile under the repository's supported Node 24 range.

Run the focused regression tests with:

```sh
node --test scripts/issue-44093-stream-high-water-mark.test.mjs
```

The test exercises the `writeOrBuffer` function directly from the dependency
patch because the bundled stream implementation is private and not exported by
the package.

The full Rocket.Chat test suite was not run: dependencies are not linked in
this checkout, and the changed stream implementation is bundled inside the
patched dependency rather than exposed through a Rocket.Chat testable module.

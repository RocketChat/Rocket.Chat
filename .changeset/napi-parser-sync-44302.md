---
'@rocket.chat/message-parser-napi': patch
---

Matches the Peggy parser on autolinked hosts with `_` or non-ASCII labels, emails that start with an emoji, `__ __`, and `<#channel>` / `!#channel`. Verified by the `js_parity_*` tests in `src/parser.rs`, which compare the full AST with the Peggy output.

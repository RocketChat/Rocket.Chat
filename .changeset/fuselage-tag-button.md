---
'@rocket.chat/fuselage': minor
---

`Tag` takes `is='button'` to render a `<button type='button'>` that keeps the tag's look and is disabled for real when `disabled`, for a tag that acts, such as a filter toggled with `aria-pressed`. Without `is`, it still renders `a` with `href` and `span` otherwise.

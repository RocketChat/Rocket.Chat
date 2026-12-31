---
'@rocket.chat/ui-registration': patch
---

Eliminates full-form re-renders on every keystroke in `LoginForm` and `RegisterForm` by removing top-level `watch()` subscriptions.

---
'@rocket.chat/meteor': patch
---

Fixes `validateEmailDomain` so `Accounts_UseDefaultBlockedDomainsList` is enforced even when `Accounts_BlockedDomainsList` is empty, and normalizes domain list matching to ignore empty entries and letter case.

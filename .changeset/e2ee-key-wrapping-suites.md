---
'@rocket.chat/meteor': minor
---

Adds an E2EE setting for choosing the room key wrapping suite when updated clients generate account keys. RSA-OAEP 2048-bit is the default. Administrators can select RSA-OAEP 4096-bit, HPKE with P-521, or HPKE with X-Wing (ML-KEM-768 and X25519). Existing accounts keep their keys. Accounts provisioned with the new suites require clients that support the new key format.

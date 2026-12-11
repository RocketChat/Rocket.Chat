---
'@rocket.chat/meteor': patch
---

Validates import file names against the import file store: `uploadImportFile` checks the name before creating an import operation, and `getImportFileData` only reads stored names that resolve inside the store

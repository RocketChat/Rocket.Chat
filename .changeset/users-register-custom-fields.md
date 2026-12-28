---
'@rocket.chat/meteor': patch
'@rocket.chat/model-typings': patch
'@rocket.chat/models': patch
'@rocket.chat/ui-registration': patch
---

Fixes `POST /api/v1/users.register` skipping `Accounts_CustomFields` validation when `customFields` is omitted (except during first-admin bootstrap when no admin exists yet), returns `error-user-registration-custom-field` directly in `errorType` with matching `RegisterForm` error handling, allows optional `select` custom fields to be omitted or empty without writing blank values to array `modifyRecordField`, and updates only submitted DM subscription `customFields` keys via `Subscriptions.updateCustomFieldsDirectMessagesByUserId`.

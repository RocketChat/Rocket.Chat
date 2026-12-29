export type { IExchangeProvider } from './definition/IExchangeProvider.js';
export type * from './definition/types.js';
export { ExchangeError, isExchangeError } from './errors.js';
export type { ExchangeErrorCode } from './errors.js';
export { logger } from './logger.js';
export { scrubForLog } from './scrub.js';
export { EwsTransport } from './ews/EwsTransport.js';
export type { EwsTransportConfig } from './ews/EwsTransport.js';
export { EwsTransportPool } from './ews/EwsTransportPool.js';
export { ExchangeEwsProvider } from './ews/ExchangeEwsProvider.js';
export { MicrosoftGraphProvider } from './graph/MicrosoftGraphProvider.js';
export {
	detachExchangeProvider,
	getCalendarSyncWindow,
	getExchangeProvider,
	isServerSyncEnabled,
	setCalendarSyncWindowDays,
	setExchangeProvider,
} from './registry.js';
export { MAILBOX_CONCURRENCY } from './sync/limits.js';
export { runCalendarSync } from './sync/calendar/runCalendarSync.js';
export type { CalendarSyncRunSummary } from './sync/calendar/runCalendarSync.js';
export { syncCalendarForUser } from './sync/calendar/syncCalendarForUser.js';
export { runContactSync } from './sync/contacts/runContactSync.js';
export type { ContactSyncRunSummary } from './sync/contacts/runContactSync.js';
export { syncContactsForUser } from './sync/contacts/syncContactsForUser.js';
export { whenSyncsIdle } from './sync/syncLease.js';
export { deleteUserContactAvatars } from './sync/contacts/contactAvatars.js';
export { normalizeE164 } from './sync/contacts/normalizeE164.js';

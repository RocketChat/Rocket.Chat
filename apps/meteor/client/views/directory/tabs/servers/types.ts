import type { OperationResult } from '@rocket.chat/rest-typings';

/** A room another server lists (fmn-spiral-6 remote-rooms R4) */
export type RemoteRoom = OperationResult<'GET', '/v1/xmpp/rooms.browse'>['rooms'][number];

/** The search form of another server's user directory (R6) */
export type RemoteUserSearchForm = OperationResult<'GET', '/v1/xmpp/users.searchForm'>;

/** What another server's user directory found (R6) */
export type RemoteUserSearchResults = OperationResult<'POST', '/v1/xmpp/users.search'>;

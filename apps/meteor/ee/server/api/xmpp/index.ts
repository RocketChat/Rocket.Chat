import { XMPPServer } from '@rocket.chat/core-services';
import type { XmppRemoteRefusal } from '@rocket.chat/core-services';
import { validateBadRequestErrorResponse, validateUnauthorizedErrorResponse } from '@rocket.chat/rest-typings';

import {
	GETXmppRoomsBrowseQuerySchema,
	GETXmppRoomsBrowseResponseSchema,
	GETXmppUsersSearchFormQuerySchema,
	GETXmppUsersSearchFormResponseSchema,
	POSTXmppRoomsJoinBodySchema,
	POSTXmppRoomsJoinResponseSchema,
	POSTXmppUsersSearchBodySchema,
	POSTXmppUsersSearchResponseSchema,
} from './schemas';
import type { ExtractRoutesFromAPI } from '../../../../server/api/ApiClass';
import { API } from '../../../../server/api/api';
import { isXMPPServerEnabled } from '../../../../server/services/federation/utils';

/** Each call asks another server something, so a user may not make it ask too often */
const rateLimiterOptions = { numRequestsAllowed: 30, intervalTimeInMS: 60_000 };

const errorResponses = { 400: validateBadRequestErrorResponse, 401: validateUnauthorizedErrorResponse };

/** The conditions a room refuses a join with that have a message of their own (XEP-0045 section 7.2) */
const EXPLAINED_REFUSALS = ['registration-required', 'forbidden', 'service-unavailable', 'conflict', 'not-allowed'];

/** The failure a refusal answers with: its reason as the translatable error, and the remote server's condition as a detail */
export const refusal = ({ reason, condition }: Pick<XmppRemoteRefusal, 'reason' | 'condition'>) => {
	const error =
		reason === 'refused' && condition && EXPLAINED_REFUSALS.includes(condition)
			? `error-xmpp-remote-refused-${condition}`
			: `error-xmpp-remote-${reason}`;
	return API.v1.failure(error, error, undefined, { details: { reason, ...(condition && { condition }) } });
};

const xmppEndpoints = API.v1
	.post(
		'xmpp/rooms.join',
		{
			authRequired: true,
			license: ['federation'],
			body: POSTXmppRoomsJoinBodySchema,
			rateLimiterOptions,
			response: { 200: POSTXmppRoomsJoinResponseSchema, ...errorResponses },
		},
		async function action() {
			if (!isXMPPServerEnabled()) {
				return refusal({ reason: 'federation-off' });
			}
			const outcome = await XMPPServer.joinRemoteRoomByAddress(this.userId, this.bodyParams.roomJid, this.bodyParams.password);
			if (!outcome.ok) {
				return refusal(outcome);
			}
			return API.v1.success({ rid: outcome.rid, name: outcome.name, alreadyMember: outcome.alreadyMember });
		},
	)
	.get(
		'xmpp/rooms.browse',
		{
			authRequired: true,
			license: ['federation'],
			query: GETXmppRoomsBrowseQuerySchema,
			rateLimiterOptions,
			response: { 200: GETXmppRoomsBrowseResponseSchema, ...errorResponses },
		},
		async function action() {
			if (!isXMPPServerEnabled()) {
				return refusal({ reason: 'federation-off' });
			}
			const outcome = await XMPPServer.browseRemoteRooms(this.userId, this.queryParams.service, this.queryParams.after);
			if (!outcome.ok) {
				return refusal(outcome);
			}
			const { service, rooms, next, truncated } = outcome;
			return API.v1.success({ service, rooms, ...(next && { next }), truncated });
		},
	)
	.get(
		'xmpp/users.searchForm',
		{
			authRequired: true,
			license: ['federation'],
			query: GETXmppUsersSearchFormQuerySchema,
			rateLimiterOptions,
			response: { 200: GETXmppUsersSearchFormResponseSchema, ...errorResponses },
		},
		async function action() {
			if (!isXMPPServerEnabled()) {
				return refusal({ reason: 'federation-off' });
			}
			const outcome = await XMPPServer.remoteUserSearchForm(this.queryParams.server);
			if (!outcome.ok) {
				return refusal(outcome);
			}
			const { service, instructions, fields } = outcome;
			return API.v1.success({ service, ...(instructions && { instructions }), fields });
		},
	)
	.post(
		'xmpp/users.search',
		{
			authRequired: true,
			license: ['federation'],
			body: POSTXmppUsersSearchBodySchema,
			rateLimiterOptions,
			response: { 200: POSTXmppUsersSearchResponseSchema, ...errorResponses },
		},
		async function action() {
			if (!isXMPPServerEnabled()) {
				return refusal({ reason: 'federation-off' });
			}
			const outcome = await XMPPServer.searchRemoteUsers(this.bodyParams.server, this.bodyParams.fields);
			if (!outcome.ok) {
				return refusal(outcome);
			}
			const { service, columns, users } = outcome;
			return API.v1.success({ service, columns, users });
		},
	);

export type XmppEndpoints = ExtractRoutesFromAPI<typeof xmppEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends XmppEndpoints {}
}

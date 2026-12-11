import type { IServerEvents, XmppAuditServerEventKey } from '@rocket.chat/core-typings';
import { ServerEvents } from '@rocket.chat/models';
import {
	ajv,
	ajvQuery,
	paginatedResponseProperties,
	paginationQueryProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { PaginatedRequest, PaginatedResult } from '@rocket.chat/rest-typings';

import type { ExtractRoutesFromAPI } from '../../../server/api/ApiClass';
import { API } from '../../../server/api/api';
import { getPaginationItems } from '../../../server/api/lib/getPaginationItems';

export const XMPP_AUDIT_EVENT_TYPES = [
	'xmpp.link.established',
	'xmpp.link.closed',
	'xmpp.peer.rejected',
	'xmpp.room.join.refused',
	'xmpp.room.moderator.granted',
	'xmpp.room.membership.requested',
	'xmpp.room.membership.approved',
	'xmpp.room.membership.denied',
	'xmpp.room.temporary.deleted',
] as const satisfies readonly XmppAuditServerEventKey[];

type AuditXmppParams = PaginatedRequest<{
	start?: string;
	end?: string;
	type?: XmppAuditServerEventKey;
	domain?: string;
}>;

const isAuditXmppProps = ajvQuery.compile<AuditXmppParams>({
	type: 'object',
	properties: {
		start: { type: 'string', format: 'date-time' },
		end: { type: 'string', format: 'date-time' },
		type: { type: 'string', enum: XMPP_AUDIT_EVENT_TYPES },
		domain: { type: 'string' },
		...paginationQueryProperties,
	},
	additionalProperties: false,
});

const auditXmppResponseSchema = ajv.compile<PaginatedResult<{ events: IServerEvents[XmppAuditServerEventKey][] }>>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		events: { type: 'array', items: { type: 'object' } },
		...paginatedResponseProperties,
	},
	required: ['events', 'count', 'offset', 'total'],
	additionalProperties: false,
});

const auditXmppEndpoints = API.v1.get(
	'audit.xmpp',
	{
		authRequired: true,
		permissionsRequired: ['can-audit'],
		license: ['auditing'],
		query: isAuditXmppProps,
		response: {
			200: auditXmppResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { start, end, type, domain } = this.queryParams;
		const { offset, count } = await getPaginationItems(this.queryParams);

		const { cursor, totalCount } = ServerEvents.findPaginatedXmppAuditEventsInPeriod(
			{
				types: type ? [type] : [...XMPP_AUDIT_EVENT_TYPES],
				start: start ? new Date(start) : new Date(0),
				end: end ? new Date(end) : new Date(),
				...(domain?.trim() && { domain: domain.trim() }),
			},
			{ sort: { ts: -1 }, skip: offset, limit: count },
		);
		const [events, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			events: events as IServerEvents[XmppAuditServerEventKey][],
			count: events.length,
			offset,
			total,
		});
	},
);

export type AuditXmppEndpoints = ExtractRoutesFromAPI<typeof auditXmppEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends AuditXmppEndpoints {}
}

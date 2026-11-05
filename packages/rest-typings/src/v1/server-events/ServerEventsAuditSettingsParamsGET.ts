import type { IAuditServerActor } from '@rocket.chat/core-typings';

import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

export type ServerEventsAuditSettingsParamsGET = PaginatedRequest<{
	start?: string;
	end?: string;
	settingId?: string;
	actor?: IAuditServerActor;
}>;

const ServerEventsAuditSettingsParamsGetSchema = {
	type: 'object',
	properties: {
		sort: {
			type: 'string',
			nullable: true,
			description:
				'JSON object ordering by timestamp, `{"ts": 1}` or `{"ts": -1}`; only the `ts` key is honored and the default is `{"ts": -1}`.',
		},
		...paginationQueryProperties,
		start: {
			type: 'string',
			nullable: true,
			description: 'Only returns events since this date and time (defaults to the epoch); must be a valid date.',
		},
		end: {
			type: 'string',
			nullable: true,
			description: 'Only returns events up to this date and time (defaults to now); must be a valid date.',
		},
		settingId: {
			type: 'string',
			nullable: true,
			description: 'Only returns events that changed the setting with this ID.',
		},
		actor: {
			type: 'object',
			nullable: true,
			properties: {
				type: {
					type: 'string',
					nullable: true,
				},
				_id: {
					type: 'string',
					nullable: true,
				},
				username: {
					type: 'string',
					nullable: true,
				},
				ip: {
					type: 'string',
					nullable: true,
				},
				useragent: {
					type: 'string',
					nullable: true,
				},
				reason: {
					type: 'string',
					nullable: true,
				},
			},
			description:
				'Only returns events performed by this actor; an object whose properties (`type`, `_id`, `username`, `ip`, `useragent`, `reason`) must all match.',
		},
	},
	additionalProperties: false,
};

export const isServerEventsAuditSettingsProps = ajvQuery.compile<ServerEventsAuditSettingsParamsGET>(
	ServerEventsAuditSettingsParamsGetSchema,
);

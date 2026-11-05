import type { IServerEvents } from '@rocket.chat/core-typings';

import type { PaginatedResult } from '../../helpers/PaginatedResult.js';
import type { ServerEventsAuditSettingsParamsGET } from './ServerEventsAuditSettingsParamsGET.js';

export type ServerEventsEndpoints = {
	'/v1/audit.settings': {
		GET: (params: ServerEventsAuditSettingsParamsGET) => PaginatedResult<{
			events: IServerEvents['settings.changed'][];
		}>;
	};
};

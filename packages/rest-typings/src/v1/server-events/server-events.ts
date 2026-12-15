import type { IServerEvents } from '@rocket.chat/core-typings';

import type { PaginatedResult } from '../../helpers/PaginatedResult';
import type { ServerEventsAuditSettingsParamsGET } from './ServerEventsAuditSettingsParamsGET';

export type ServerEventsEndpoints = {
	'/v1/audit.settings': {
		GET: (params: ServerEventsAuditSettingsParamsGET) => PaginatedResult<{
			events: IServerEvents['settings.changed'][];
		}>;
	};
};

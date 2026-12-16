import type {
	ICallHistorySearchFilters,
	ICallHistorySearchPagination,
	ICallHistorySearchResult,
} from '@rocket.chat/apps-engine/definition/accessors';
import type { ICallHistoryItem } from '@rocket.chat/apps-engine/definition/mediaCalls';
import { z } from 'zod';

import { request, shaped, type } from '../../rpc/contract';

const filters = shaped<ICallHistorySearchFilters>()({});

const pagination = shaped<ICallHistorySearchPagination>()({});

/** The call history of the users of the workspace, as the app reads it for one user. */
export const callHistory = {
	getById: request({
		input: z.strictObject({ id: z.string(), uid: z.string() }),
		output: type<ICallHistoryItem | undefined>(),
	}),
	getByCallId: request({
		input: z.strictObject({ callId: z.string(), uid: z.string() }),
		output: type<ICallHistoryItem | undefined>(),
	}),
	search: request({
		input: z.strictObject({ uid: z.string(), filters: filters.optional(), pagination: pagination.optional() }),
		output: type<ICallHistorySearchResult | undefined>(),
	}),
};

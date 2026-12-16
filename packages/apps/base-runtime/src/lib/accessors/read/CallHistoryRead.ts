import type {
	ICallHistoryRead,
	ICallHistorySearchFilters,
	ICallHistorySearchPagination,
	ICallHistorySearchResult,
} from '@rocket.chat/apps-engine/definition/accessors';
import type { ICallHistoryItem } from '@rocket.chat/apps-engine/definition/mediaCalls';

import type { HostClient } from '../../host';

export class CallHistoryRead implements ICallHistoryRead {
	constructor(private readonly host: HostClient) {}

	public getById(id: string, uid: string): Promise<ICallHistoryItem | undefined> {
		return this.host.request('callHistory.getById', { id, uid });
	}

	public getByCallId(callId: string, uid: string): Promise<ICallHistoryItem | undefined> {
		return this.host.request('callHistory.getByCallId', { callId, uid });
	}

	public search(
		uid: string,
		filters?: ICallHistorySearchFilters,
		pagination?: ICallHistorySearchPagination,
	): Promise<ICallHistorySearchResult | undefined> {
		return this.host.request('callHistory.search', { uid, filters, pagination });
	}
}

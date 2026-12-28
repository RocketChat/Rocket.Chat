import type { IHttp, IModify, IPersistence, IRead } from '../accessors';
import type { AppMethod } from '../metadata';

export interface ILivechatAvailabilityChangedContext {
	/** Omitted when all departments should be checked. */
	departmentIds?: string[];
	reason: 'agent-status' | 'business-hours';
}

/**
 * Requires livechat-status.read. Recheck availability with isOnlineAsync before
 * acting: a status write need not change whether a department is online.
 */
export interface IPostLivechatAvailabilityChanged {
	[AppMethod.EXECUTE_POST_LIVECHAT_AVAILABILITY_CHANGED](
		context: ILivechatAvailabilityChangedContext,
		read: IRead,
		http: IHttp,
		persistence: IPersistence,
		modify: IModify,
	): Promise<void>;
}

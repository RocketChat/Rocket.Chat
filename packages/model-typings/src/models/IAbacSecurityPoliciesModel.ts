import type { IAbacSecurityPolicy } from '@rocket.chat/core-typings';
import type { FindOptions, UpdateResult } from 'mongodb';

import type { IBaseModel } from './IBaseModel';

export interface IAbacSecurityPoliciesModel extends IBaseModel<IAbacSecurityPolicy> {
	findActive(options?: FindOptions<IAbacSecurityPolicy>): Promise<IAbacSecurityPolicy | null>;
	insertPolicy(policy: Omit<IAbacSecurityPolicy, '_id' | '_updatedAt'>): Promise<IAbacSecurityPolicy['_id']>;
	deactivateActive(deactivatedAt: Date): Promise<UpdateResult>;
	activateById(_id: IAbacSecurityPolicy['_id'], activatedAt: Date): Promise<UpdateResult>;
	claimAccessRecompute(instanceId: string, now: Date, claimedUntil: Date): Promise<Omit<IAbacSecurityPolicy, 'xml'> | null>;
	saveAccessRecomputeProgress(_id: IAbacSecurityPolicy['_id'], lastMessageId: string, claimedUntil: Date): Promise<UpdateResult>;
	finishAccessRecompute(_id: IAbacSecurityPolicy['_id'], doneAt: Date): Promise<UpdateResult>;
}

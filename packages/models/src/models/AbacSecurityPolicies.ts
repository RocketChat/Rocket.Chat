import type { IAbacSecurityPolicy } from '@rocket.chat/core-typings';
import type { IAbacSecurityPoliciesModel } from '@rocket.chat/model-typings';
import type { Db, FindOptions, IndexDescription, UpdateResult } from 'mongodb';

import { BaseRaw } from './BaseRaw';

export class AbacSecurityPoliciesRaw extends BaseRaw<IAbacSecurityPolicy> implements IAbacSecurityPoliciesModel {
	constructor(db: Db) {
		super(db, 'abac_security_policies');
	}

	protected override modelIndexes(): IndexDescription[] {
		return [{ key: { active: 1 }, unique: true, partialFilterExpression: { active: true } }, { key: { policyId: 1, uploadedAt: -1 } }];
	}

	findActive(options: FindOptions<IAbacSecurityPolicy> = {}): Promise<IAbacSecurityPolicy | null> {
		return this.findOne({ active: true }, options);
	}

	async insertPolicy(policy: Omit<IAbacSecurityPolicy, '_id' | '_updatedAt'>): Promise<IAbacSecurityPolicy['_id']> {
		const { insertedId } = await this.insertOne(policy);
		return insertedId;
	}

	deactivateActive(deactivatedAt: Date): Promise<UpdateResult> {
		return this.updateMany({ active: true }, { $set: { active: false, deactivatedAt } });
	}

	activateById(_id: IAbacSecurityPolicy['_id'], activatedAt: Date): Promise<UpdateResult> {
		return this.updateOne({ _id }, { $set: { active: true, activatedAt } });
	}
}

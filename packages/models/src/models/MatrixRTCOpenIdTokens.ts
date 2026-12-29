import type { IMatrixRTCOpenIdToken } from '@rocket.chat/core-typings';
import type { IMatrixRTCOpenIdTokensModel } from '@rocket.chat/model-typings';
import type { Db, IndexDescription } from 'mongodb';

import { BaseRaw } from './BaseRaw.js';

export class MatrixRTCOpenIdTokensRaw extends BaseRaw<IMatrixRTCOpenIdToken> implements IMatrixRTCOpenIdTokensModel {
	constructor(db: Db) {
		super(db, 'matrix_rtc_openid_tokens');
	}

	protected override modelIndexes(): IndexDescription[] {
		return [{ key: { expiresAt: 1 }, expireAfterSeconds: 0 }];
	}

	async insertToken(token: IMatrixRTCOpenIdToken): Promise<void> {
		await this.insertOne(token);
	}

	findOneUnexpiredById(_id: IMatrixRTCOpenIdToken['_id'], now = new Date()): Promise<IMatrixRTCOpenIdToken | null> {
		return this.findOne({ _id, expiresAt: { $gt: now } });
	}
}

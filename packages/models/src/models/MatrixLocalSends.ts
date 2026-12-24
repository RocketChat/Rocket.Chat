import type { IMatrixLocalSend, IMatrixLocalSendsModel } from '@rocket.chat/model-typings';
import type { ClientSession, Db, IndexDescription } from 'mongodb';

import { BaseRaw } from './BaseRaw';

export class MatrixLocalSendsRaw extends BaseRaw<IMatrixLocalSend> implements IMatrixLocalSendsModel {
	constructor(db: Db) {
		super(db, 'matrix_local_sends');
	}

	protected override modelIndexes(): IndexDescription[] {
		return [{ key: { nextAttempt: 1 } }];
	}

	claimNextDue(now: Date, until: Date): Promise<IMatrixLocalSend | null> {
		return this.findOneAndUpdate(
			{ nextAttempt: { $lte: now } },
			{ $set: { nextAttempt: until } },
			{ sort: { nextAttempt: 1 }, returnDocument: 'after' },
		);
	}

	/** The receipt and its cancellation fence must commit in the same SDK transaction. */
	markCommitted(db: Db, session: ClientSession, { _id, admissionId, digest }: IMatrixLocalSend) {
		return db
			.collection<IMatrixLocalSend>(this.getCollectionName())
			.updateOne({ _id, admissionId, digest }, { $set: { committed: true } }, { session });
	}

	removeMatchingAdmission({ _id, admissionId, digest, edit, media }: IMatrixLocalSend, session: ClientSession) {
		return this.deleteOne(
			{
				_id,
				admissionId,
				digest,
				edit: edit ?? { $exists: false },
				media: media ?? { $exists: false },
				committed: { $ne: true },
			},
			{ session },
		);
	}

	removeAdmission(_id: string, admissionId: string, options?: { session: ClientSession }) {
		return this.deleteOne({ _id, admissionId }, options);
	}
}

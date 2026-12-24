import type { IEncryptedContentFederation } from '@rocket.chat/core-typings';
import type { ClientSession, Db, DeleteResult, UpdateResult } from 'mongodb';

import type { IBaseModel } from './IBaseModel';

/** Private send authorization, never part of a published message. */
export interface IMatrixLocalSend {
	_id: string;
	admissionId: string;
	digest: string;
	roomId: string;
	sender: string;
	deviceId: string;
	revision: string;
	audience: string;
	membership?: string;
	edit?: { originalId: string; content: IEncryptedContentFederation };
	media?: { _id: string; expiresAt: Date };
	committed?: true;
	nextAttempt: Date;
}

export interface IMatrixLocalSendsModel extends IBaseModel<IMatrixLocalSend> {
	claimNextDue(now: Date, until: Date): Promise<IMatrixLocalSend | null>;
	markCommitted(db: Db, session: ClientSession, pending: IMatrixLocalSend): Promise<UpdateResult>;
	removeMatchingAdmission(pending: IMatrixLocalSend, session: ClientSession): Promise<DeleteResult>;
	removeAdmission(_id: string, admissionId: string, options?: { session: ClientSession }): Promise<DeleteResult>;
}

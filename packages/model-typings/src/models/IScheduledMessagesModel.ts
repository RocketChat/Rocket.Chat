import type { IScheduledMessage, ScheduledMessageEditableFields } from '@rocket.chat/core-typings';
import type { FindCursor, UpdateResult } from 'mongodb';

import type { IBaseModel } from './IBaseModel';

export interface IScheduledMessagesModel extends IBaseModel<IScheduledMessage> {
	findNextDueDate(): Promise<Date | undefined>;
	claimNextDue(now: Date): Promise<IScheduledMessage | null>;
	claimByIdAndUserId(_id: IScheduledMessage['_id'], uid: string, now: Date): Promise<IScheduledMessage | null>;
	setFailedById(_id: IScheduledMessage['_id'], error: string): Promise<UpdateResult>;
	findStaleSending(claimedBefore: Date): FindCursor<IScheduledMessage>;
	findByRoomId(rid: string): FindCursor<IScheduledMessage>;
	findByUserId(uid: string): FindCursor<IScheduledMessage>;
	findAll(): FindCursor<IScheduledMessage>;
	countByUserId(uid: string): Promise<number>;
	findOneByIdAndUserId(_id: IScheduledMessage['_id'], uid: string): Promise<IScheduledMessage | null>;
	updateEditableByIdAndUserId(
		_id: IScheduledMessage['_id'],
		uid: string,
		set: ScheduledMessageEditableFields & { status?: 'pending' },
	): Promise<IScheduledMessage | null>;
	removeFileAndTextById(_id: IScheduledMessage['_id'], fileId: string): Promise<UpdateResult>;
	deleteEditableByIdAndUserId(_id: IScheduledMessage['_id'], uid: string): Promise<IScheduledMessage | null>;
}

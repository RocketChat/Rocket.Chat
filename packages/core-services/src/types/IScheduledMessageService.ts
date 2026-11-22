import type { IRoom, IScheduledMessage, IUser, ScheduledMessageEditableFields } from '@rocket.chat/core-typings';

export type ScheduledMessageCreateParams = Pick<
	IScheduledMessage,
	'rid' | 'msg' | 'scheduledAt' | 'tmid' | 'tshow' | 'files' | 't' | 'content' | 'e2eMentions'
>;

export interface IScheduledMessageService {
	create(uid: IUser['_id'], params: ScheduledMessageCreateParams): Promise<IScheduledMessage>;
	list(uid: IUser['_id']): Promise<IScheduledMessage[]>;
	update(
		uid: IUser['_id'],
		scheduledMessageId: IScheduledMessage['_id'],
		params: ScheduledMessageEditableFields,
	): Promise<IScheduledMessage>;
	delete(uid: IUser['_id'], scheduledMessageId: IScheduledMessage['_id']): Promise<void>;
	sendNow(uid: IUser['_id'], scheduledMessageId: IScheduledMessage['_id']): Promise<void>;
	deleteByRoomId(rid: IRoom['_id']): Promise<void>;
	deleteByUserId(uid: IUser['_id']): Promise<void>;
}

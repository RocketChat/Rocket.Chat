import type {
	IMessage,
	IRoom,
	IUser,
	ILivechatDepartment,
	MessageTypesValues,
	MessageAttachment,
	IMessageWithPendingFileImport,
	ISecurityAccessRequirement,
	ISecurityReaderAccess,
} from '@rocket.chat/core-typings';
import type {
	AggregationCursor,
	CountDocumentsOptions,
	FindCursor,
	FindOptions,
	AggregateOptions,
	InsertOneResult,
	DeleteResult,
	UpdateResult,
	Document,
	Filter,
	WithId,
} from 'mongodb';

import type { DocumentWithProjection, FindOptionsWithProjection } from '../types/DocumentWithProjection';
import type { FindPaginated, IBaseModel } from './IBaseModel';

type PaginatedRequest<S extends string = string> = {
	count?: number;
	offset?: number;
	sort?: `{ "${S}": ${1 | -1} }` | string;
	/* deprecated */
	query?: string;
};
export interface IMessagesModel extends IBaseModel<IMessage> {
	findPaginatedVisibleByMentionAndRoomId<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		username: IUser['username'],
		rid: IRoom['_id'],
		options?: O,
		readerAccess?: ISecurityReaderAccess,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>>;

	readableBy(readerAccess: ISecurityReaderAccess): Filter<IMessage>;
	findLabeledWithoutAccessRequirement<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;
	setSecurityAccessById(_id: IMessage['_id'], securityAccess: ISecurityAccessRequirement): Promise<UpdateResult>;

	findVisibleByMentionAndRoomId<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		username: IUser['username'],
		rid: IRoom['_id'],
		options?: O,
		readerAccess?: ISecurityReaderAccess,
	): FindCursor<DocumentWithProjection<T, O>>;

	findStarredByUserAtRoom<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: IUser['_id'],
		roomId: IRoom['_id'],
		options?: O,
		readerAccess?: ISecurityReaderAccess,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>>;

	findPaginatedByRoomIdAndType<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: IRoom['_id'],
		type: IMessage['t'],
		options?: O,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>>;

	findDiscussionsByIdsAndText<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		drids: IRoom['_id'][],
		text: string,
		options?: O,
		readerAccess?: ISecurityReaderAccess,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>>;

	findAllNumberOfTransferredRooms(p: {
		start: Date;
		end: Date;
		departmentId?: ILivechatDepartment['_id'];
		onlyCount: true;
		options?: PaginatedRequest;
	}): AggregationCursor<{ total: number }>;

	findAllNumberOfTransferredRooms(p: {
		start: Date;
		end: Date;
		departmentId?: ILivechatDepartment['_id'];
		onlyCount?: false;
		options?: PaginatedRequest;
	}): AggregationCursor<{ _id: string | null; numberOfTransferredRooms: number }>;

	getTotalOfMessagesSentByDate(params: { start: Date; end: Date; options?: any }): Promise<any[]>;

	findLivechatClosedMessages<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: IRoom['_id'],
		searchTerm?: string,
		options?: O,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>>;
	findLivechatMessagesWithoutTypes<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: IRoom['_id'],
		ignoredTypes: IMessage['t'][],
		showSystemMessages: boolean,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;
	countRoomsWithStarredMessages(options: AggregateOptions): Promise<number>;

	countRoomsWithPinnedMessages(options: AggregateOptions): Promise<number>;

	setBlocksById(_id: string, blocks: Required<IMessage>['blocks']): Promise<void>;

	countRoomsWithMessageType(type: IMessage['t'], options: AggregateOptions): Promise<number>;

	countByType(type: IMessage['t'], options: CountDocumentsOptions): Promise<number>;

	findPaginatedPinnedByRoom<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: IMessage['rid'],
		options?: O,
		readerAccess?: ISecurityReaderAccess,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>>;

	setFederationReactionEventId(username: string, _id: string, reaction: string, federationEventId: string): Promise<void>;

	unsetFederationReactionEventId(federationEventId: string, _id: string, reaction: string): Promise<void>;

	findOneByFederationId(federationEventId: string): Promise<IMessage | null>;

	findLatestFederationThreadMessageByTmid(tmid: string, messageId: IMessage['_id']): Promise<IMessage | null>;

	setFederationEventIdById(_id: string, federationEventId: string): Promise<void>;

	removeByRoomId(roomId: IRoom['_id']): Promise<DeleteResult>;

	findVisibleByRoomIdNotContainingTypesBeforeTs<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		roomId: IRoom['_id'],
		types: IMessage['t'][],
		ts: Date,
		showSystemMessages: boolean,
		options?: O,
		showThreadMessages?: boolean,
	): FindCursor<DocumentWithProjection<T, O>>;

	findLivechatClosingMessage<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: IRoom['_id'],
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null>;

	setReactions(messageId: string, reactions: IMessage['reactions']): Promise<UpdateResult>;
	setRoomIdByToken(token: string, rid: string): Promise<UpdateResult | Document>;
	createWithTypeRoomIdMessageUserAndUnread(
		type: MessageTypesValues,
		rid: string,
		message: string,
		user: Pick<IMessage['u'], '_id' | 'username' | 'name'>,
		unread?: boolean,
		extraData?: Partial<IMessage>,
	): Promise<InsertOneResult<IMessage>>;
	unsetReactions(messageId: string): Promise<UpdateResult>;
	addTranslations(messageId: string, translations: Record<string, string>, providerName: string): Promise<UpdateResult>;
	addAttachmentTranslations(messageId: string, attachmentIndex: string, translations: Record<string, string>): Promise<UpdateResult>;
	setImportFileRocketChatAttachment(
		importFileId: string,
		rocketChatUrl: string,
		attachment: MessageAttachment,
	): Promise<UpdateResult | Document>;
	countVisibleByRoomIdBetweenTimestampsInclusive(
		roomId: string,
		afterTimestamp: Date,
		beforeTimestamp: Date,
		readerAccess?: ISecurityReaderAccess,
	): Promise<number>;

	findByMention<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		username: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;
	findVisibleThreadByThreadId<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		tmid: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;

	findFilesByUserId(userId: string, options?: FindOptions<IMessage>): FindCursor<Pick<IMessage, 'file' | 'files'>>;
	findVisibleByIds<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		ids: string[],
		options?: O,
		readerAccess?: ISecurityReaderAccess,
	): FindCursor<DocumentWithProjection<T, O>>;
	findVisibleByRoomIdNotContainingTypes<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		roomId: string,
		types: MessageTypesValues[],
		options?: O,
		showThreadMessages?: boolean,
		readerAccess?: ISecurityReaderAccess,
	): FindCursor<DocumentWithProjection<T, O>>;
	findDiscussionRoomIdsContainingTypes(types: MessageTypesValues[]): Promise<IRoom['_id'][]>;
	countVisibleByRoomIdContainingTypes(roomId: string, types: MessageTypesValues[]): Promise<number>;
	findFilesByRoomIdPinnedTimestampAndUsers<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		rid: string,
		excludePinned: boolean,
		ignoreDiscussion: boolean,
		ts: Filter<IMessage>['ts'],
		users: string[],
		ignoreThreads: boolean,
		excludeIds: string[],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;
	findVisibleByRoomId<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;
	findDiscussionByRoomIdPinnedTimestampAndUsers<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		rid: string,
		excludePinned: boolean,
		ts: Filter<IMessage>['ts'],
		users: string[],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;
	findVisibleByRoomIdAfterTimestamp<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: string,
		timestamp: Date,
		showThreadMessages?: boolean,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;
	findVisibleByRoomIdBeforeTimestampNotContainingTypes<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		roomId: string,
		timestamp: Date,
		types: MessageTypesValues[],
		options?: O,
		showThreadMessages?: boolean,
		inclusive?: boolean,
		readerAccess?: ISecurityReaderAccess,
	): FindCursor<DocumentWithProjection<T, O>>;

	findVisibleByRoomIdBetweenTimestampsNotContainingTypes<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		roomId: string,
		afterTimestamp: Date,
		beforeTimestamp: Date,
		types: MessageTypesValues[],
		options?: O,
		showThreadMessages?: boolean,
		inclusive?: boolean,
		readerAccess?: ISecurityReaderAccess,
	): FindCursor<DocumentWithProjection<T, O>>;
	countVisibleByRoomIdBetweenTimestampsNotContainingTypes(
		roomId: string,
		afterTimestamp: Date,
		beforeTimestamp: Date,
		types: MessageTypesValues[],
		showThreadMessages?: boolean,
		inclusive?: boolean,
		readerAccess?: ISecurityReaderAccess,
	): Promise<number>;
	findVisibleByRoomIdBeforeTimestamp<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: string,
		timestamp: Date,
		showThreadMessages?: boolean,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;
	getLastTimestamp(options?: FindOptions<IMessage>): Promise<Date | undefined>;
	findOneBySlackBotIdAndSlackTs(slackBotId: string, slackTs: Date): Promise<IMessage | null>;
	findByRoomIdAndMessageIds<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: string,
		messageIds: string[],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;
	findForUpdates<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomId: IMessage['rid'],
		{ updatedAt, minTs }: { updatedAt: { $lt: Date } | { $gt: Date }; minTs?: Date },
		options?: O,
		readerAccess?: ISecurityReaderAccess,
	): FindCursor<DocumentWithProjection<T, O>>;
	updateUsernameOfEditByUserId(userId: string, username: string): Promise<UpdateResult | Document>;
	updateAllUsernamesByUserId(userId: string, username: string): Promise<UpdateResult | Document>;

	setUrlsById(_id: string, urls: NonNullable<IMessage['urls']>): Promise<UpdateResult>;
	getLastVisibleUserMessageSentByRoomId(rid: string, messageId?: string): Promise<IMessage | null>;

	findOneBySlackTs(slackTs: Date): Promise<IMessage | null>;

	cloneAndSaveAsHistoryById(_id: string, user: IMessage['u']): Promise<InsertOneResult<IMessage>>;
	cloneAndSaveAsHistoryByRecord(record: IMessage, user: IMessage['u']): Promise<InsertOneResult<IMessage>>;

	setAsDeletedByIdAndUser(_id: string, user: IMessage['u']): Promise<UpdateResult>;
	setAsDeletedByIdsAndUser(_ids: string[], user: IMessage['u']): Promise<Document | UpdateResult>;
	setHiddenById(_id: string, hidden: boolean): Promise<UpdateResult>;
	setHiddenByIds(_ids: string[], hidden: boolean): Promise<Document | UpdateResult>;
	setPinnedByIdAndUserId(
		_id: string,
		pinnedBy: Pick<IUser, '_id' | 'username'> | undefined,
		pinned?: boolean,
		pinnedAt?: Date,
	): Promise<UpdateResult>;
	findOneByRoomIdAndMessageId<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: string,
		messageId: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null>;
	findOneVisibleByRoomIdAndMessageId<T extends Document = IMessage, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: string,
		messageId: string,
		options?: O,
		readerAccess?: ISecurityReaderAccess,
	): Promise<DocumentWithProjection<T, O> | null>;

	updateUserStarById(_id: string, userId: string, starred?: boolean): Promise<UpdateResult>;
	updateUsernameAndMessageOfMentionByIdAndOldUsername(
		_id: string,
		oldUsername: string,
		newUsername: string,
		newMessage: string,
	): Promise<UpdateResult>;
	unlinkUserId(userId: string, newUserId: string, newUsername: string, newNameAlias: string): Promise<UpdateResult | Document>;
	setReceiptsArchivedById(ids: string[], archived: boolean): Promise<UpdateResult | Document>;
	setSlackBotIdAndSlackTs(_id: string, slackBotId: string, slackTs: Date): Promise<UpdateResult>;
	setMessageAttachments(_id: string, attachments: IMessage['attachments']): Promise<UpdateResult>;

	removeByRoomIds(rids: string[]): Promise<DeleteResult>;

	findThreadsByRoomIdPinnedTimestampAndUsers<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		data: { rid: string; pinned: boolean; ignoreDiscussion?: boolean; ts: Filter<IMessage>['ts']; users: string[] },
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;

	removeByIdPinnedTimestampLimitAndUsers(
		rid: string,
		ignorePinned: boolean,
		ignoreDiscussion: boolean,
		ts: Filter<IMessage>['ts'],
		limit: number,
		users: string[],
		ignoreThreads: boolean,
		selectedMessageIds?: string[],
	): Promise<{ count: number; deletedIds: string[] }>;
	findByIdPinnedTimestampLimitAndUsers(
		rid: string,
		ignorePinned: boolean,
		ignoreDiscussion: boolean,
		ts: Filter<IMessage>['ts'],
		limit: number,
		users: string[],
		ignoreThreads: boolean,
		excludeIds?: string[],
	): Promise<string[]>;
	removeByUserId(userId: string): Promise<DeleteResult>;
	getThreadFollowsByThreadId(tmid: string): Promise<string[] | undefined>;
	setVisibleMessagesAsRead(rid: string, until: Date): Promise<UpdateResult | Document>;
	getMessageByFileIdAndUsername(fileID: string, userId: string): Promise<IMessage | null>;
	getMessageByFileId(fileID: string): Promise<IMessage | null>;
	setThreadMessagesAsRead(rid: string, tmid: string, until: Date): Promise<UpdateResult | Document>;
	aggregateReadableLabeledReplyStatsByThreadIds(
		tmids: IMessage['_id'][],
		readerAccess: ISecurityReaderAccess,
	): Promise<{ _id: IMessage['_id']; count: number; lastTs: Date; users: IUser['_id'][] }[]>;
	findThreadIdsOfReadableLabeledRepliesByRoomId(rid: IRoom['_id'], readerAccess: ISecurityReaderAccess): Promise<IMessage['_id'][]>;
	hasLabeledRepliesByThreadId(tmid: IMessage['_id']): Promise<boolean>;
	updateRepliesByThreadId(tmid: string, replies: string[], ts: Date): Promise<UpdateResult>;
	refreshDiscussionMetadata(room: Pick<IRoom, '_id' | 'msgs' | 'lm'>): Promise<null | WithId<IMessage>>;
	incDiscussionMetadata(room: Pick<IRoom, '_id' | 'lm'>, dcountInc: number): Promise<null | WithId<IMessage>>;
	findUnreadThreadMessagesByDate(
		rid: string,
		tmid: string,
		userId: string,
		after: Date,
	): FindCursor<Pick<IMessage, '_id' | 't' | 'pinned' | 'drid' | 'tmid'>>;
	findVisibleUnreadMessagesByRoomAndDate(rid: string, after: Date): FindCursor<Pick<IMessage, '_id' | 't' | 'pinned' | 'drid' | 'tmid'>>;
	setAsReadById(_id: string): Promise<UpdateResult>;
	countThreads(): Promise<number>;
	addThreadFollowerByThreadId(tmid: string, userId: string): Promise<UpdateResult>;
	findAllImportedMessagesWithFilesToDownload(): FindCursor<IMessageWithPendingFileImport>;
	countAllImportedMessagesWithFilesToDownload(): Promise<number>;
	findAgentLastMessageByVisitorLastMessageTs(roomId: string, visitorLastMessageTs: Date): Promise<IMessage | null>;
	removeThreadFollowerByThreadId(tmid: string, userId: string): Promise<UpdateResult>;

	findThreadsByRoomId(rid: string, skip: number, limit: number): FindCursor<IMessage>;
	decreaseReplyCountById(_id: string, inc?: number): Promise<IMessage | null>;
	countPinned(options?: CountDocumentsOptions): Promise<number>;
	countStarred(options?: CountDocumentsOptions): Promise<number>;
	removeFileAttachmentsByMessageIds(_ids: string[], replaceWith?: MessageAttachment): Promise<Document | UpdateResult>;
	clearFilesByMessageIds(_ids: string[]): Promise<Document | UpdateResult>;
	findByDiscussionIdsOrQuotingInRoomIds<
		T extends Document = IMessage,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		drids: IRoom['_id'][],
		messageLinkPattern: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;
	replaceQuotedFileAttachmentsByMessageIds(
		_ids: string[],
		messageLinkPattern: string,
		replaceWith: MessageAttachment,
	): Promise<Document | UpdateResult>;
}

import type { ExtractDataToParams, IAuditServerActor, IRoom, IServerEvent, IServerEvents } from '@rocket.chat/core-typings';
import type { Document, FindCursor } from 'mongodb';

import type { FindPaginated, IBaseModel } from './IBaseModel';
import type { DocumentWithProjection, FindOptionsWithProjection } from '../types/DocumentWithProjection';

export interface IServerEventsModel extends IBaseModel<IServerEvent> {
	findLastFailedAttemptByIp(ip: string): Promise<IServerEvent | null>;
	findLastFailedAttemptByUsername(username: string): Promise<IServerEvent | null>;
	findLastSuccessfulAttemptByIp(ip: string): Promise<IServerEvent | null>;
	findLastSuccessfulAttemptByUsername(username: string): Promise<IServerEvent | null>;
	countFailedAttemptsByUsernameSince(username: string, since: Date): Promise<number>;
	countFailedAttemptsByIpSince(ip: string, since: Date): Promise<number>;
	createAuditServerEvent<K extends keyof IServerEvents, E extends IServerEvents[K]>(
		key: K,
		data: ExtractDataToParams<E>,
		actor: IAuditServerActor,
	): Promise<void>;
	createAuditServerEvents<K extends keyof IServerEvents>(
		events: Array<{ key: K; data: ExtractDataToParams<IServerEvents[K]>; actor: IAuditServerActor }>,
	): Promise<void>;
	/** The audit events about the room, within the period */
	findAuditEventsByRoomIdInPeriod<T extends Document = IServerEvent, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: IRoom['_id'],
		start: Date,
		end: Date,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>>;
	/** The audit events of the given types within the period, about the peer domains that contain the domain text when it is given */
	findPaginatedXmppAuditEventsInPeriod<
		T extends Document = IServerEvent,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		filter: { types: IServerEvent['t'][]; start: Date; end: Date; domain?: string },
		options?: O,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>>;
}

import type {
	ExtractDataToParams,
	IAuditServerActor,
	IRoom,
	IServerEvent,
	IServerEvents,
	RocketChatRecordDeleted,
} from '@rocket.chat/core-typings';
import { ServerEventType } from '@rocket.chat/core-typings';
import type {
	DocumentWithProjection,
	FindOptionsWithProjection,
	FindPaginated,
	InsertionModel,
	IServerEventsModel,
} from '@rocket.chat/model-typings';
import { escapeRegExp } from '@rocket.chat/tools';
import type { Collection, Db, Document, FindCursor, IndexDescription } from 'mongodb';

import { BaseRaw } from './BaseRaw';

export class ServerEventsRaw extends BaseRaw<IServerEvent> implements IServerEventsModel {
	constructor(db: Db, trash?: Collection<RocketChatRecordDeleted<IServerEvent>>) {
		super(db, 'server_events', trash);
	}

	protected override modelIndexes(): IndexDescription[] {
		return [
			{ key: { t: 1, ip: 1, ts: -1 } },
			{ key: { 't': 1, 'u.username': 1, 'ts': -1 } },
			{ key: { 'data.value._id': 1 }, sparse: true },
		];
	}

	async findLastFailedAttemptByIp(ip: string): Promise<IServerEvent | null> {
		return this.findOne<IServerEvent>(
			{
				ip,
				t: ServerEventType.FAILED_LOGIN_ATTEMPT,
			},
			{ sort: { ts: -1 } },
		);
	}

	async findLastFailedAttemptByUsername(username: string): Promise<IServerEvent | null> {
		return this.findOne<IServerEvent>(
			{
				'u.username': username,
				't': ServerEventType.FAILED_LOGIN_ATTEMPT,
			},
			{ sort: { ts: -1 } },
		);
	}

	async findLastSuccessfulAttemptByIp(ip: string): Promise<IServerEvent | null> {
		return this.findOne<IServerEvent>(
			{
				ip,
				t: ServerEventType.LOGIN,
			},
			{ sort: { ts: -1 } },
		);
	}

	async findLastSuccessfulAttemptByUsername(username: string): Promise<IServerEvent | null> {
		return this.findOne<IServerEvent>(
			{
				'u.username': username,
				't': ServerEventType.LOGIN,
			},
			{ sort: { ts: -1 } },
		);
	}

	async countFailedAttemptsByUsernameSince(username: string, since: Date): Promise<number> {
		return this.countDocuments({
			'u.username': username,
			't': ServerEventType.FAILED_LOGIN_ATTEMPT,
			'ts': {
				$gte: since,
			},
		});
	}

	countFailedAttemptsByIpSince(ip: string, since: Date): Promise<number> {
		return this.countDocuments({
			ip,
			t: ServerEventType.FAILED_LOGIN_ATTEMPT,
			ts: {
				$gte: since,
			},
		});
	}

	async createAuditServerEvent<K extends keyof IServerEvents, E extends IServerEvents[K]>(
		key: K,
		data: ExtractDataToParams<E>,
		actor: IAuditServerActor,
	): Promise<void> {
		await this.insertOne(toAuditServerEvent(key, data, actor));
	}

	async createAuditServerEvents<K extends keyof IServerEvents>(
		events: Array<{ key: K; data: ExtractDataToParams<IServerEvents[K]>; actor: IAuditServerActor }>,
	): Promise<void> {
		await this.insertMany(
			events.map(({ key, data, actor }) => toAuditServerEvent(key, data, actor)),
			{ ordered: false },
		);
	}

	findAuditEventsByRoomIdInPeriod<T extends Document = IServerEvent, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		rid: IRoom['_id'],
		start: Date,
		end: Date,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>(
			{
				data: { $elemMatch: { 'key': { $in: ['room', 'object'] }, 'value._id': rid } },
				ts: { $gte: start, $lte: end },
			},
			options,
		);
	}

	findPaginatedXmppAuditEventsInPeriod<
		T extends Document = IServerEvent,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		{ types, start, end, domain }: { types: IServerEvent['t'][]; start: Date; end: Date; domain?: string },
		options?: O,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>> {
		const text = domain && escapeRegExp(domain);
		return this.findPaginated<T, O>(
			{
				t: { $in: types },
				ts: { $gte: start, $lte: end },
				...(text && {
					data: {
						$elemMatch: {
							$or: [
								{ key: 'domain', value: { $regex: text, $options: 'i' } },
								{ key: 'occupant', value: { $regex: `@[^/]*${text}[^/]*(/|$)`, $options: 'i' } },
							],
						},
					},
				}),
			},
			options,
		);
	}
}

function toAuditServerEvent<K extends keyof IServerEvents, E extends IServerEvents[K]>(
	key: K,
	data: ExtractDataToParams<E>,
	actor: IAuditServerActor,
): InsertionModel<IServerEvent> {
	return {
		t: key,
		ts: new Date(),
		actor,
		data: Object.entries(data).map(([key, value]) => ({ key, value })),
		// deprecated just to keep backward compatibility
		ip: '0.0.0.0',
		...(actor.type === 'user' && { ip: actor?.ip || '0.0.0.0', u: { _id: actor._id, username: actor.username } }),
	};
}

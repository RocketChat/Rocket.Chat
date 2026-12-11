import type { IUserSession, IUserSessionConnection, RocketChatRecordDeleted } from '@rocket.chat/core-typings';
import type { IUsersSessionsModel, DocumentWithProjection, FindOptionsWithProjection } from '@rocket.chat/model-typings';
import type { FindCursor, Collection, Db, Document } from 'mongodb';

import { BaseRaw } from './BaseRaw';

export class UsersSessionsRaw extends BaseRaw<IUserSession> implements IUsersSessionsModel {
	constructor(db: Db, trash?: Collection<RocketChatRecordDeleted<IUserSession>>) {
		super(db, 'usersSessions', trash, {
			preventSetUpdatedAt: true,
			collectionNameResolver(name) {
				return name;
			},
		});
	}

	updateConnectionStatusById(uid: string, connectionId: string, status: string): ReturnType<BaseRaw<IUserSession>['updateOne']> {
		const query = {
			'_id': uid,
			'connections.id': connectionId,
		};

		const update = {
			$set: {
				'connections.$.status': status,
				'connections.$._updatedAt': new Date(),
			},
		};

		return this.updateOne(query, update);
	}

	async removeConnectionsFromInstanceId(instanceId: string): ReturnType<BaseRaw<IUserSession>['updateMany']> {
		return this.updateMany(
			{
				'connections.instanceId': instanceId,
			},
			{
				$pull: {
					connections: {
						instanceId,
					},
				},
			},
		);
	}

	removeConnectionsFromOtherInstanceIds(instanceIds: string[]): ReturnType<BaseRaw<IUserSession>['updateMany']> {
		return this.updateMany(
			{},
			{
				$pull: {
					connections: {
						instanceId: {
							$nin: instanceIds,
						},
					},
				},
			},
		);
	}

	removeConnectionById(uid: string, connectionId: string): ReturnType<BaseRaw<IUserSession>['updateOne']> {
		return this.updateOne(
			{ _id: uid },
			{
				$pull: {
					connections: {
						id: connectionId,
					},
				},
			},
		);
	}

	findByInstanceId(instanceId: string): FindCursor<IUserSession> {
		return this.find({
			'connections.instanceId': instanceId,
		});
	}

	refreshConnectionById(uid: string, connectionId: string): ReturnType<BaseRaw<IUserSession>['updateOne']> {
		return this.updateOne({ '_id': uid, 'connections.id': connectionId }, { $set: { 'connections.$._updatedAt': new Date() } });
	}

	/** Adds the connection unless the user already has one with that id, and tells whether it was added. */
	async addConnectionById(
		userId: string,
		{ id, instanceId, status }: Pick<IUserSessionConnection, 'id' | 'instanceId' | 'status'>,
	): Promise<boolean> {
		const now = new Date();
		const connection = { id, instanceId, status, _createdAt: now, _updatedAt: now };

		const pushed = await this.updateOne({ '_id': userId, 'connections.id': { $ne: id } }, { $push: { connections: connection } });
		if (pushed.matchedCount > 0) {
			return true;
		}

		const inserted = await this.updateOne({ _id: userId }, { $setOnInsert: { connections: [connection] } }, { upsert: true });
		return inserted.upsertedCount > 0;
	}

	findByOtherInstanceIds<T extends Document = IUserSession, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		instanceIds: string[],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>(
			{
				'connections.instanceId': {
					$exists: true,
					$nin: instanceIds,
				},
			},
			options,
		);
	}
}

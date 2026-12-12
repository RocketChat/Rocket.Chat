import type { IRole, RocketChatRecordDeleted } from '@rocket.chat/core-typings';
import type { IRolesModel, DocumentWithProjection, FindOptionsWithProjection } from '@rocket.chat/model-typings';
import type { FindCursor, Db, Filter, FindOptions, Document, CountDocumentsOptions } from 'mongodb';

import { BaseRaw, type TrashStore } from './BaseRaw';

export class RolesRaw extends BaseRaw<IRole> implements IRolesModel {
	constructor(db: Db, trash?: TrashStore<RocketChatRecordDeleted<IRole>>) {
		super(db, 'roles', trash);
	}

	findByUpdatedDate<T extends Document = IRole, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		updatedAfterDate: Date,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			_updatedAt: { $gte: new Date(updatedAfterDate) },
		};

		return options ? this.find<T, O>(query, options) : this.find<T, O>(query);
	}

	findOneByIdOrName<P extends Document = IRole, O extends FindOptionsWithProjection<P> = FindOptionsWithProjection<P>>(
		_idOrName: IRole['_id'],
		options?: O,
	): Promise<DocumentWithProjection<P, O> | null> {
		const query: Filter<IRole> = {
			$or: [
				{
					_id: _idOrName,
				},
				{
					name: _idOrName,
				},
			],
		};

		return this.findOne<P, O>(query, options);
	}

	async findOneByName<P = IRole>(name: IRole['name'], options?: any): Promise<IRole | P | null> {
		const query: Filter<IRole> = {
			name,
		};

		return this.findOne<IRole>(query, options);
	}

	findInIds<P>(ids: IRole['_id'][], options?: FindOptions<IRole>): P extends Pick<IRole, '_id'> ? FindCursor<P> : FindCursor<IRole> {
		const query: Filter<IRole> = {
			_id: {
				$in: ids,
			},
		};

		return this.find(query, options || {}) as P extends Pick<IRole, '_id'> ? FindCursor<P> : FindCursor<IRole>;
	}

	findInIdsOrNames<P>(
		_idsOrNames: IRole['_id'][],
		options?: FindOptions<IRole>,
	): P extends Pick<IRole, '_id'> ? FindCursor<P> : FindCursor<IRole> {
		const query: Filter<IRole> = {
			$or: [
				{
					_id: {
						$in: _idsOrNames,
					},
				},
				{
					name: {
						$in: _idsOrNames,
					},
				},
			],
		};

		return this.find(query, options || {}) as P extends Pick<IRole, '_id'> ? FindCursor<P> : FindCursor<IRole>;
	}

	findByScope<T extends Document = IRole, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		scope: IRole['scope'],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			scope,
		};

		return this.find<T, O>(query, options);
	}

	countByScope(scope: IRole['scope'], options?: CountDocumentsOptions): Promise<number> {
		const query = {
			scope,
		};

		return this.countDocuments(query, options);
	}

	findCustomRoles<T extends Document = IRole, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		// roles older than the `protected` field carry no value at all, so `false` would miss them
		const query: Filter<IRole> = {
			protected: { $ne: true },
		};

		return this.find<T, O>(query, options);
	}

	countCustomRoles(options?: CountDocumentsOptions): Promise<number> {
		const query: Filter<IRole> = {
			protected: { $ne: true },
		};

		return this.countDocuments(query, options || {});
	}

	async updateById(
		_id: IRole['_id'],
		name: IRole['name'],
		scope: IRole['scope'],
		description: IRole['description'] = '',
		mandatory2fa: IRole['mandatory2fa'] = false,
	): Promise<IRole> {
		const response = await this.findOneAndUpdate(
			{ _id },
			{
				$set: {
					name,
					scope,
					description,
					mandatory2fa,
				},
			},
			{ upsert: true, returnDocument: 'after' },
		);

		if (!response) {
			console.log('Role not found', _id, name);
			throw new Error('Role not found');
		}

		return response;
	}

	async createWithRandomId(
		name: IRole['name'],
		scope: IRole['scope'] = 'Users',
		description = '',
		protectedRole = true,
		mandatory2fa = false,
	): Promise<IRole> {
		const role = {
			name,
			scope,
			description,
			protected: protectedRole,
			mandatory2fa,
		};

		const res = await this.insertOne(role);

		return {
			_id: res.insertedId,
			_updatedAt: new Date(), // TODO: this should be set by the BaseRaw, but we need to set it here to return a complete IRole object
			...role,
		};
	}
}

import type { IAbacAttribute } from '@rocket.chat/core-typings';
import type { DocumentWithProjection, FindOptionsWithProjection } from '@rocket.chat/model-typings';
import type { Db, DeleteResult, Document, FindCursor, FindOptions, IndexDescription, UpdateResult } from 'mongodb';

import { BaseRaw } from './BaseRaw';

export class AbacAttributesRaw extends BaseRaw<IAbacAttribute> {
	constructor(db: Db) {
		super(db, 'abac_attributes');
	}

	protected override modelIndexes(): IndexDescription[] {
		return [{ key: { key: 1 }, unique: true }, { key: { values: 1 } }];
	}

	findOneByKey(key: string, options: FindOptions<IAbacAttribute> = {}): Promise<IAbacAttribute | null> {
		return this.findOne({ key }, options);
	}

	findAll<T extends Document = IAbacAttribute, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>({}, options);
	}

	findWithRules(): FindCursor<Pick<IAbacAttribute, 'key' | 'values' | 'rule'>> {
		return this.find<Pick<IAbacAttribute, 'key' | 'values' | 'rule'>>(
			{ rule: { $exists: true } },
			{ projection: { _id: 0, key: 1, values: 1, rule: 1 } },
		);
	}

	countWithoutRule(): Promise<number> {
		return this.countDocuments({ rule: { $exists: false } });
	}

	upsertGeneratedByKey({ key, values, rule, source }: Pick<IAbacAttribute, 'key' | 'values' | 'rule' | 'source'>): Promise<UpdateResult> {
		return this.updateOne({ key }, { $set: { values, rule, source } }, { upsert: true });
	}

	deleteAllExceptKeys(keys: string[]): Promise<DeleteResult> {
		return this.deleteMany({ key: { $nin: keys } });
	}

	findAllKeys(): Promise<string[]> {
		return this.distinct('key');
	}

	async countTotalValues(): Promise<number> {
		const [result] = await this.aggregate<{ totalValues: number }>([
			{
				$group: {
					_id: null,
					totalValues: {
						$sum: {
							$size: {
								$ifNull: ['$values', []],
							},
						},
					},
				},
			},
		]).toArray();

		return result?.totalValues ?? 0;
	}
}

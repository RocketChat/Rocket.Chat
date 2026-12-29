import type { RocketChatRecordDeleted } from '@rocket.chat/core-typings';
import type {
	IBaseModel,
	DefaultFields,
	ResultFields,
	FindPaginated,
	InsertionModel,
	DocumentWithProjection,
	FindOptionsWithProjection,
	DocumentWithDriverProjection,
	FindOneAndUpdateOptionsWithProjection,
} from '@rocket.chat/model-typings';
import { traceInstanceMethods } from '@rocket.chat/tracing';
import { ObjectId } from 'mongodb';
import type {
	AggregationCursor,
	AggregateOptions,
	BulkWriteResult,
	IndexDescriptionInfo,
	IndexSpecification,
	CreateIndexesOptions,
	AnyBulkWriteOperation,
	BulkWriteOptions,
	ChangeStream,
	Collection,
	CollectionOptions,
	Db,
	Filter,
	FindOneAndUpdateOptions,
	IndexDescription,
	InsertOneOptions,
	OptionalUnlessRequiredId,
	UpdateFilter,
	WithId,
	UpdateOptions,
	Document,
	FindOptions,
	FindCursor,
	UpdateResult,
	InsertManyResult,
	InsertOneResult,
	DeleteResult,
	DeleteOptions,
	FindOneAndDeleteOptions,
	CountDocumentsOptions,
	ClientSession,
} from 'mongodb';

import { getCollectionName } from '../getCollectionName';
import { UpdaterImpl } from '../updater';
import type { Updater } from '../updater';
import { setUpdatedAt } from './setUpdatedAt';

const warnFields =
	process.env.NODE_ENV !== 'production' || process.env.SHOW_WARNINGS === 'true'
		? (...rest: any): void => {
				console.warn(...rest, new Error().stack);
			}
		: (): void => undefined;

export type TrashStore<T extends Document> = Pick<
	Collection<T>,
	'find' | 'findOne' | 'countDocuments' | 'updateOne' | 'bulkWrite' | 'deleteOne'
>;

type ModelOptions = {
	preventSetUpdatedAt?: boolean;
	collectionNameResolver?: (name: string) => string;
	collection?: CollectionOptions;
};

// Model methods and private fields must share the same traced instance.
class TracedModel {
	constructor() {
		return traceInstanceMethods(this);
	}
}

export abstract class BaseRaw<
	T extends { _id: string },
	C extends DefaultFields<T> = undefined,
	TDeleted extends RocketChatRecordDeleted<T> = RocketChatRecordDeleted<T>,
>
	extends TracedModel
	implements IBaseModel<T, C, TDeleted>
{
	protected defaultFields: C | undefined;

	readonly #col: Collection<T>;

	private preventSetUpdatedAt: boolean;

	/**
	 * Collection name to store data.
	 */
	private collectionName: string;

	/**
	 * @param db MongoDB instance
	 * @param name Name of the model without any prefix. Used by trash records to set the `__collection__` field.
	 * @param trash Trash collection instance
	 * @param options Model options
	 */
	constructor(
		db: Db,
		protected name: string,
		private readonly trash?: TrashStore<TDeleted>,
		options?: ModelOptions,
	) {
		super();
		this.collectionName = options?.collectionNameResolver ? options.collectionNameResolver(name) : getCollectionName(name);

		this.#col = db.collection(this.collectionName, options?.collection || {});

		void this.createIndexes();

		this.preventSetUpdatedAt = options?.preventSetUpdatedAt ?? false;
	}

	private pendingIndexes: Promise<void> | undefined;

	public async createIndexes() {
		const indexes = this.modelIndexes();

		if (indexes?.length) {
			if (this.pendingIndexes) {
				await this.pendingIndexes;
			}

			this.pendingIndexes = this.#col.createIndexes(indexes).catch((e) => {
				console.warn(`Some indexes for collection '${this.collectionName}' could not be created:\n\t${e.message}`);
			}) as unknown as Promise<void>;

			void this.pendingIndexes.finally(() => {
				this.pendingIndexes = undefined;
			});

			return this.pendingIndexes;
		}
	}

	protected modelIndexes(): IndexDescription[] | undefined {
		return undefined;
	}

	getCollectionName(): string {
		return this.collectionName;
	}

	aggregate<P extends Document = Document>(pipeline: Document[], options?: AggregateOptions): AggregationCursor<P> {
		return this.#col.aggregate<P>(pipeline, options);
	}

	bulkWrite(operations: readonly AnyBulkWriteOperation<T>[], options?: BulkWriteOptions): Promise<BulkWriteResult> {
		return this.#col.bulkWrite(operations, options);
	}

	indexes(): Promise<IndexDescriptionInfo[]> {
		return this.#col.indexes();
	}

	createIndex(key: IndexSpecification, options?: CreateIndexesOptions): Promise<string> {
		return this.#col.createIndex(key, options);
	}

	dropIndex(name: string): Promise<Document> {
		return this.#col.dropIndex(name);
	}

	updateManyWithoutTimestamp(filter: Filter<T>, update: UpdateFilter<T> | Document[]): Promise<UpdateResult> {
		return this.#col.updateMany(filter, update);
	}

	distinct<K extends keyof WithId<T>>(key: K, filter: Filter<T> = {}) {
		return this.#col.distinct(key, filter);
	}

	updateOneWithoutTimestamp(filter: Filter<T>, update: UpdateFilter<T>) {
		return this.#col.updateOne(filter, update);
	}

	findOneAndUpdateWithPipeline(
		filter: Filter<T>,
		pipeline: Document[],
		options: FindOneAndUpdateOptions & { includeResultMetadata?: false },
	) {
		return this.#col.findOneAndUpdate(filter, pipeline, options);
	}

	public getUpdater(): Updater<T> {
		return new UpdaterImpl<T>();
	}

	public updateFromUpdater(query: Filter<T>, updater: Updater<T>, options: UpdateOptions = {}): Promise<UpdateResult> {
		const updateFilter = updater.getUpdateFilter();
		return this.updateOne(query, updateFilter, options).catch((e) => {
			console.warn(e, updateFilter);
			throw e;
		});
	}

	private doNotMixInclusionAndExclusionFields(options: FindOptions<T> = {}): FindOptions<T> {
		const optionsDef = this.ensureDefaultFields(options);
		if (optionsDef?.projection === undefined) {
			return optionsDef;
		}

		const projection: Record<string, any> = optionsDef?.projection;
		const entries = Object.entries(projection);
		const inclusionEntries = entries.filter(([, value]) => value !== 0 && value !== false);
		const isMixed = inclusionEntries.length > 0 && inclusionEntries.length < entries.length;

		return {
			...optionsDef,
			// a mixed projection gets its exclusions dropped into a new object; `projection` may be owned by the caller
			projection: isMixed ? Object.fromEntries(inclusionEntries) : projection,
		};
	}

	private ensureDefaultFields<P extends Document>(options: FindOptions<P>): FindOptions<P>;

	private ensureDefaultFields<P extends Document>(
		options?: FindOptions<P> & { fields?: FindOptions<P>['projection'] },
	): FindOptions<P> | FindOptions<T> | undefined {
		if (options?.fields) {
			warnFields("Using 'fields' in models is deprecated.", options);
		}

		if (this.defaultFields === undefined) {
			return options;
		}

		const { fields: deprecatedFields, projection, ...rest } = options || {};

		const fields = { ...deprecatedFields, ...projection };

		return {
			projection: this.defaultFields,
			...(fields && Object.values(fields).length && { projection: fields }),
			...rest,
		};
	}

	/*
	 * Every finder below asserts its result. `this.#col` is a `Collection<T>` and yields `WithId<T>`,
	 * while the signatures return `DocumentWithProjection<P, O>` — a conditional type TS cannot reduce
	 * while `P` and `O` are still type parameters, so it cannot verify the assignment either way.
	 * Assert to the declared type rather than `any`, so a Promise/FindCursor mix-up still fails to compile.
	 * The cursor cases need the `unknown` hop because `FindCursor` is invariant in its element type.
	 */

	public findOneAndUpdate<P extends Document = T, O extends FindOneAndUpdateOptionsWithProjection = FindOneAndUpdateOptionsWithProjection>(
		query: Filter<T>,
		update: UpdateFilter<T> | T,
		options?: O,
	): Promise<DocumentWithDriverProjection<P, O> | null> {
		this.setUpdatedAt(update);

		if (options?.upsert && !('_id' in update || (update.$set && '_id' in update.$set)) && !('_id' in query)) {
			update.$setOnInsert = {
				...(update.$setOnInsert || {}),
				_id: new ObjectId().toHexString(),
			} as Partial<T> & { _id: string };
		}

		const result = this.#col.findOneAndUpdate(query, update, (options || {}) as FindOneAndUpdateOptions);

		return result as Promise<DocumentWithDriverProjection<P, O> | null>;
	}

	async findOneById<P extends Document = T, O extends FindOptionsWithProjection<P> = FindOptionsWithProjection<P>>(
		_id: T['_id'],
		options?: O,
	): Promise<DocumentWithProjection<P, O> | null> {
		return this.findOne<P, O>({ _id } as Filter<T>, options);
	}

	async findOne<P extends Document = T, O extends FindOptionsWithProjection<P> = FindOptionsWithProjection<P>>(
		query: Filter<T> | T['_id'] = {},
		options?: O,
	): Promise<DocumentWithProjection<P, O> | null> {
		const q: Filter<T> = typeof query === 'string' ? ({ _id: query } as Filter<T>) : query;
		const optionsDef = this.doNotMixInclusionAndExclusionFields(options);
		if (optionsDef) {
			return this.#col.findOne(q, optionsDef) as Promise<DocumentWithProjection<P, O> | null>;
		}
		return this.#col.findOne(q) as Promise<DocumentWithProjection<P, O> | null>;
	}

	find<P extends Document = T, O extends FindOptionsWithProjection<P> = FindOptionsWithProjection<P>>(
		query: Filter<T> = {},
		options?: O,
	): FindCursor<DocumentWithProjection<P, O>> {
		const optionsDef = this.doNotMixInclusionAndExclusionFields(options);
		return this.#col.find(query, optionsDef) as unknown as FindCursor<DocumentWithProjection<P, O>>;
	}

	findPaginated<P extends Document = T, O extends FindOptionsWithProjection<P> = FindOptionsWithProjection<P>>(
		query: Filter<T> = {},
		options?: O,
	): FindPaginated<FindCursor<DocumentWithProjection<P, O>>> {
		const optionsDef = this.doNotMixInclusionAndExclusionFields(options);

		const cursor = optionsDef ? this.#col.find(query, optionsDef) : this.#col.find(query);
		const totalCount = this.#col.countDocuments(query, options?.collation ? { collation: options.collation } : undefined);

		return {
			cursor: cursor as unknown as FindCursor<DocumentWithProjection<P, O>>,
			totalCount,
		};
	}

	/**
	 * @deprecated use {@link updateOne} or {@link updateAny} instead
	 */
	update(
		filter: Filter<T>,
		update: UpdateFilter<T> | Partial<T>,
		options?: UpdateOptions & { multi?: true },
	): Promise<UpdateResult | Document> {
		const operation = options?.multi ? 'updateMany' : 'updateOne';

		return this[operation](filter, update, options);
	}

	updateOne(filter: Filter<T>, update: UpdateFilter<T>, options?: UpdateOptions): Promise<UpdateResult> {
		this.setUpdatedAt(update);
		if (options) {
			if (options.upsert && !('_id' in update || (update.$set && '_id' in update.$set)) && !('_id' in filter)) {
				update.$setOnInsert = {
					...(update.$setOnInsert || {}),
					_id: new ObjectId().toHexString(),
				} as Partial<T> & { _id: string };
			}
			return this.#col.updateOne(filter, update, options);
		}
		return this.#col.updateOne(filter, update);
	}

	updateMany(filter: Filter<T>, update: UpdateFilter<T> | Partial<T>, options?: UpdateOptions): Promise<UpdateResult> {
		this.setUpdatedAt(update);
		if (options) {
			return this.#col.updateMany(filter, update, options);
		}
		return this.#col.updateMany(filter, update);
	}

	insertMany(docs: InsertionModel<T>[], options?: BulkWriteOptions): Promise<InsertManyResult<T>> {
		docs = docs.map((doc) => {
			if (!doc._id || typeof doc._id !== 'string') {
				const oid = new ObjectId();
				doc = { ...doc, _id: oid.toHexString() } as InsertionModel<T>;
			}
			this.setUpdatedAt(doc);
			return doc;
		});

		// TODO reavaluate following type casting
		return this.#col.insertMany(docs as unknown as OptionalUnlessRequiredId<T>[], options || {});
	}

	insertOne(doc: InsertionModel<T>, options?: InsertOneOptions): Promise<InsertOneResult<T>> {
		if (!doc._id || typeof doc._id !== 'string') {
			const oid = new ObjectId();
			doc = { _id: oid.toHexString(), ...doc };
		}

		this.setUpdatedAt(doc);

		// TODO reavaluate following type casting
		return this.#col.insertOne(doc as unknown as OptionalUnlessRequiredId<T>, options || {});
	}

	removeById(_id: T['_id'], options?: { session?: ClientSession }): Promise<DeleteResult> {
		return this.deleteOne({ _id } as Filter<T>, { session: options?.session });
	}

	removeByIds(ids: T['_id'][]): Promise<DeleteResult> {
		return this.deleteMany({ _id: { $in: ids } } as unknown as Filter<T>);
	}

	async deleteOne(filter: Filter<T>, options?: DeleteOptions & { bypassDocumentValidation?: boolean }): Promise<DeleteResult> {
		if (!this.trash) {
			if (options) {
				return this.#col.deleteOne(filter, options);
			}
			return this.#col.deleteOne(filter);
		}

		const doc = await this.findOne(filter);

		if (doc) {
			const { _id, ...record } = doc;

			const trash: TDeleted = {
				...record,
				_deletedAt: new Date(),
				__collection__: this.name,
			} as unknown as TDeleted;

			// since the operation is not atomic, we need to make sure that the record is not already deleted/inserted
			await this.trash?.updateOne(
				{ _id } as Filter<TDeleted>,
				{ $set: trash },
				{
					upsert: true,
				},
			);
		}

		if (options) {
			return this.#col.deleteOne(filter, options);
		}
		return this.#col.deleteOne(filter);
	}

	/**
	 * No projection narrowing: whether the model archives to a trash collection is a runtime detail
	 * (a constructor argument), and the trash path has to read the whole document to archive it, so
	 * it returns every field regardless of the projection. Narrowing here would claim a filtering
	 * that only happens for models without a trash collection.
	 */
	async findOneAndDelete(filter: Filter<T>, options?: FindOneAndDeleteOptions): Promise<WithId<T> | null> {
		if (!this.trash) {
			return this.#col.findOneAndDelete(filter, options || {});
		}

		const doc = await this.#col.findOne(filter);
		if (!doc) {
			return null;
		}

		const { _id, ...record } = doc;
		const trash: TDeleted = {
			...record,
			_deletedAt: new Date(),
			__collection__: this.name,
		} as unknown as TDeleted;

		await this.trash?.updateOne(
			{ _id } as Filter<TDeleted>,
			{ $set: trash },
			{
				upsert: true,
			},
		);

		try {
			await this.#col.deleteOne({ _id } as Filter<T>);
		} catch (e) {
			await this.trash?.deleteOne({ _id } as Filter<TDeleted>);
			throw e;
		}

		return doc;
	}

	findOneAndDeleteById(_id: T['_id'], options?: FindOneAndDeleteOptions): Promise<WithId<T> | null> {
		return this.findOneAndDelete({ _id } as Filter<T>, options);
	}

	protected deleteManyPermanently(filter: Filter<T>, options?: DeleteOptions): Promise<DeleteResult> {
		return this.#col.deleteMany(filter, options);
	}

	async deleteMany(
		filter: Filter<T>,
		options?: DeleteOptions & { onTrash?: (record: ResultFields<T, C>) => void; bulkTrash?: boolean },
	): Promise<DeleteResult> {
		if (!this.trash) {
			return this.deleteManyPermanently(filter, options);
		}

		const cursor = this.find<ResultFields<T, C>>(filter, { session: options?.session });

		const ids: T['_id'][] = [];
		const trashOperations: AnyBulkWriteOperation<TDeleted>[] = [];
		let deletedCount = 0;
		for await (const doc of cursor) {
			const { _id, ...record } = doc as T;

			const trash: TDeleted = {
				...record,
				_deletedAt: new Date(),
				__collection__: this.name,
			} as unknown as TDeleted;

			ids.push(_id);

			// since the operation is not atomic, we need to make sure that the record is not already deleted/inserted
			if (options?.bulkTrash) {
				trashOperations.push({ updateOne: { filter: { _id } as Filter<TDeleted>, update: { $set: trash }, upsert: true } });
				if (trashOperations.length === 1000) {
					await this.trash?.bulkWrite(trashOperations.splice(0), { session: options.session });
					deletedCount += (await this.#col.deleteMany({ _id: { $in: ids.splice(0) } } as unknown as Filter<T>, options)).deletedCount;
				}
			} else {
				await this.trash?.updateOne(
					{ _id } as Filter<TDeleted>,
					{ $set: trash },
					{
						upsert: true,
						session: options?.session,
					},
				);
			}

			void options?.onTrash?.(doc);
		}

		if (trashOperations.length) {
			await this.trash?.bulkWrite(trashOperations, { session: options?.session });
		}

		if (!ids.length) {
			return { acknowledged: true, deletedCount };
		}

		if (options) {
			const result = await this.#col.deleteMany({ _id: { $in: ids } } as unknown as Filter<T>, options);
			return { ...result, deletedCount: result.deletedCount + deletedCount };
		}
		return this.#col.deleteMany({ _id: { $in: ids } } as unknown as Filter<T>);
	}

	// Trash
	trashFind<P extends TDeleted>(
		query: Filter<TDeleted>,
		options?: FindOptions<P extends TDeleted ? TDeleted : P>,
	): FindCursor<WithId<TDeleted>> | undefined {
		if (!this.trash) {
			return undefined;
		}

		if (options) {
			return this.trash.find(
				{
					__collection__: this.name,
					...query,
				},
				options,
			);
		}

		return this.trash.find({
			__collection__: this.name,
			...query,
		});
	}

	trashFindOneById(_id: TDeleted['_id']): Promise<TDeleted | null>;

	trashFindOneById<P extends Document>(_id: TDeleted['_id'], options: FindOptions<P extends TDeleted ? TDeleted : P>): Promise<P | null>;

	async trashFindOneById<P extends TDeleted>(
		_id: TDeleted['_id'],
		options?: FindOptions<P extends TDeleted ? TDeleted : P>,
	): Promise<WithId<P | TDeleted> | null> {
		const query = {
			_id,
			__collection__: this.name,
		} as Filter<TDeleted>;

		if (!this.trash) {
			return null;
		}

		return this.trash.findOne(query, options);
	}

	private setUpdatedAt(record: UpdateFilter<T> | InsertionModel<T>): void {
		if (this.preventSetUpdatedAt) {
			return;
		}
		setUpdatedAt(record);
	}

	trashFindDeletedAfter(deletedAt: Date): FindCursor<WithId<TDeleted>>;

	trashFindDeletedAfter<P extends Document = TDeleted>(
		deletedAt: Date,
		query?: Filter<TDeleted>,
		options?: FindOptions<P extends TDeleted ? TDeleted : P>,
	): FindCursor<WithId<TDeleted>> {
		const q = {
			__collection__: this.name,
			_deletedAt: {
				$gt: deletedAt,
			},
			...query,
		} as Filter<TDeleted>;

		if (!this.trash) {
			throw new Error('Trash is not enabled for this collection');
		}

		if (options) {
			return this.trash.find(q, options);
		}
		return this.trash.find(q);
	}

	trashFindPaginatedDeletedAfter<P extends Document = TDeleted>(
		deletedAt: Date,
		query?: Filter<TDeleted>,
		options?: FindOptions<P extends TDeleted ? TDeleted : P>,
	): FindPaginated<FindCursor<WithId<TDeleted>>> {
		const q: Filter<TDeleted> = {
			__collection__: this.name,
			_deletedAt: {
				$gt: deletedAt,
			},
			...query,
		} as Filter<TDeleted>;

		if (!this.trash) {
			throw new Error('Trash is not enabled for this collection');
		}

		const cursor = options ? this.trash.find(q, options) : this.trash.find(q);
		const totalCount = this.trash.countDocuments(q);

		return {
			cursor,
			totalCount,
		};
	}

	watch(pipeline?: object[]): ChangeStream<T> {
		return this.#col.watch(pipeline);
	}

	countDocuments(query: Filter<T>, options?: CountDocumentsOptions): Promise<number> {
		if (options) {
			return this.#col.countDocuments(query, options);
		}
		return this.#col.countDocuments(query);
	}

	estimatedDocumentCount(): Promise<number> {
		return this.#col.estimatedDocumentCount();
	}
}

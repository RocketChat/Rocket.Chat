import type {
	AvailableAgentsAggregation,
	AtLeast,
	DeepWritable,
	EmailVerificationTokenRecord,
	ILivechatAgent,
	ILoginToken,
	IMatrixLoginBinding,
	IMeteorLoginToken,
	IPersonalAccessToken,
	IRole,
	IRoom,
	IUser,
	PasswordTokenRecord,
	RocketChatRecordDeleted,
} from '@rocket.chat/core-typings';
import { ROOM_ROLE_PRIORITY_MAP, ILivechatAgentStatus, UserStatus } from '@rocket.chat/core-typings';
import type {
	DefaultFields,
	InsertionModel,
	IUsersModel,
	UserWithRoleAndSubscriptionData,
	RoomMembersByRoleOptions,
	DocumentWithProjection,
	FindOptionsWithProjection,
	FindPaginated,
} from '@rocket.chat/model-typings';
import { escapeRegExp } from '@rocket.chat/tools';
import type {
	Db,
	Filter,
	FindOptions,
	IndexDescription,
	Document,
	UpdateFilter,
	UpdateOptions,
	UpdateResult,
	FindCursor,
	SortDirection,
	FindOneAndUpdateOptions,
	AnyBulkWriteOperation,
	ChangeStream,
} from 'mongodb';

import { queryAvailableAgentsForSelection, queryStatusAgentOnline } from '../helpers';
import { BaseRaw, type TrashStore } from './BaseRaw';

const usersDefaultFields = { __rooms: 0, roomRolePriorities: 0 } as const;

const expiredLogin = (cutoff: Date) => ({
	type: { $ne: 'personalAccessToken' },
	$or: [{ when: { $lt: cutoff } }, { when: { $lt: +cutoff } }],
});

function matrixLoginTarget(_id: string, hashedToken: string, deviceId: string, cutoff: Date, deviceOwners: 0 | 1): Filter<IUser> {
	const deviceIds = {
		$concatArrays: [
			{ $ifNull: ['$services.resume.loginTokens.matrixDevice.deviceId', []] },
			{ $ifNull: ['$services.resume.matrixSuspended.deviceId', []] },
		],
	};
	const hashes = { $ifNull: ['$services.resume.loginTokens.hashedToken', []] };
	return {
		_id,
		'active': true,
		'services.resume.loginTokens': {
			$elemMatch: {
				hashedToken,
				type: { $ne: 'personalAccessToken' },
				matrixDevice: { $exists: false },
				$or: [{ when: { $gte: cutoff } }, { when: { $gte: +cutoff } }],
			},
		},
		'$expr': {
			$and: [
				{ $eq: [{ $size: { $filter: { input: hashes, cond: { $eq: ['$$this', { $literal: hashedToken }] } } } }, 1] },
				{ $eq: [{ $size: { $filter: { input: deviceIds, cond: { $eq: ['$$this', { $literal: deviceId }] } } } }, deviceOwners] },
			],
		},
	};
}

export class UsersRaw extends BaseRaw<IUser, DefaultFields<IUser>> implements IUsersModel {
	constructor(db: Db, trash?: TrashStore<RocketChatRecordDeleted<IUser>>) {
		super(db, 'users', trash, {
			collectionNameResolver(name) {
				return name;
			},
		});

		this.defaultFields = usersDefaultFields;
	}

	// Move index from constructor to here
	override modelIndexes(): IndexDescription[] {
		return [
			{ key: { __rooms: 1 }, sparse: true },
			{ key: { roles: 1 }, sparse: true },
			{ key: { name: 1 } },
			{ key: { bio: 1 }, sparse: true },
			{ key: { nickname: 1 }, sparse: true },
			{ key: { createdAt: 1 } },
			{ key: { lastLogin: 1 } },
			{ key: { status: 1 } },
			{ key: { statusText: 1 } },
			{ key: { statusConnection: 1 }, sparse: true },
			{ key: { statusExpiresAt: 1 }, partialFilterExpression: { statusExpiresAt: { $exists: true } } },
			{
				key: { 'settings.preferences.statusVisibilityDenied': 1 },
				partialFilterExpression: { 'settings.preferences.statusVisibilityDenied': { $exists: true } },
			},
			{ key: { presenceDisabledByAdmin: 1 }, partialFilterExpression: { presenceDisabledByAdmin: true } },
			{
				key: { statusVisibilityDeniedByAdmin: 1 },
				partialFilterExpression: { statusVisibilityDeniedByAdmin: { $exists: true } },
			},
			{ key: { appId: 1 }, sparse: true },
			{ key: { type: 1 } },
			{ key: { federated: 1 }, sparse: true },
			{ key: { federation: 1 }, sparse: true },
			{ key: { isRemote: 1 }, sparse: true },
			{ key: { 'services.saml.inResponseTo': 1 } },
			{ key: { openBusinessHours: 1 }, sparse: true },
			{ key: { statusLivechat: 1 }, sparse: true },
			{ key: { sipExtension: 1 }, sparse: true, unique: true },
			{ key: { language: 1 }, sparse: true },
			{ key: { 'active': 1, 'services.email2fa.enabled': 1 }, sparse: true }, // used by statistics
			{ key: { 'active': 1, 'services.totp.enabled': 1 }, sparse: true }, // used by statistics
			{ key: { importIds: 1 }, sparse: true },
			// Used for case insensitive queries
			// @deprecated
			// Should be converted to unique index later within a migration to prevent errors of duplicated
			// records. Those errors does not helps to identify the duplicated value so we need to find a
			// way to help the migration in case it happens.
			{
				key: { 'emails.address': 1 },
				unique: false,
				sparse: true,
				name: 'emails.address_insensitive',
				collation: { locale: 'en', strength: 2, caseLevel: false },
			},
			// Used for case insensitive queries
			// @deprecated
			// Should be converted to unique index later within a migration to prevent errors of duplicated
			// records. Those errors does not helps to identify the duplicated value so we need to find a
			// way to help the migration in case it happens.
			{
				key: { username: 1 },
				unique: false,
				sparse: true,
				name: 'username_insensitive',
				collation: { locale: 'en', strength: 2, caseLevel: false },
			},
			{
				key: { active: 1, lastLogin: 1 },
				partialFilterExpression: { active: true, lastLogin: { $exists: true } },
			},
			// Same keys and options as the indexes Meteor's accounts packages create, so a database they ran on already has them.
			{ key: { username: 1 }, unique: true, sparse: true },
			{ key: { 'emails.address': 1 }, unique: true, sparse: true },
			{ key: { 'services.resume.loginTokens.hashedToken': 1 }, unique: true, sparse: true },
			{ key: { 'services.resume.loginTokens.token': 1 }, unique: true, sparse: true },
			{ key: { 'services.resume.haveLoginTokensToDelete': 1 }, sparse: true },
			{ key: { 'services.resume.loginTokens.when': 1 }, sparse: true },
			{ key: { 'services.password.reset.when': 1 }, sparse: true },
			{ key: { 'services.password.enroll.when': 1 }, sparse: true },
			{ key: { 'services.email.verificationTokens.when': 1 }, sparse: true },
			{ key: { 'services.email.verificationTokens.token': 1 }, unique: true, sparse: true },
			{ key: { 'services.password.reset.token': 1 }, unique: true, sparse: true },
			{ key: { 'services.password.enroll.token': 1 }, unique: true, sparse: true },
		];
	}

	findRoomMembersSortedByRole({
		rid,
		matchUserFilter,
		visibleStatus,
		sortCriteria,
		skip,
		limit,
		subscriptionsCollection,
	}: RoomMembersByRoleOptions) {
		return this.aggregate<UserWithRoleAndSubscriptionData>(
			[
				{
					$match: matchUserFilter,
				},
				{
					$project: {
						_id: 1,
						name: 1,
						username: 1,
						nickname: 1,
						status: visibleStatus,
						avatarETag: 1,
						_updatedAt: 1,
						federated: 1,
						statusSortKey: {
							// Adding this because offline users should come last
							$cond: [{ $eq: [visibleStatus, 'offline'] }, null, visibleStatus],
						},
						rolePriority: {
							$ifNull: [`$roomRolePriorities.${rid}`, ROOM_ROLE_PRIORITY_MAP.default],
						},
					},
				},
				{ $sort: sortCriteria },
				...(skip > 0 ? [{ $skip: skip }] : []),
				...(limit > 0 ? [{ $limit: limit }] : []),
				{
					$lookup: {
						from: subscriptionsCollection,
						as: 'subscription',
						let: { userId: '$_id', roomId: rid },
						pipeline: [
							{
								$match: {
									$expr: {
										$and: [{ $eq: ['$rid', '$$roomId'] }, { $eq: ['$u._id', '$$userId'] }],
									},
								},
							},
							{ $project: { roles: 1, status: 1, ts: 1 } },
						],
					},
				},
				{
					$addFields: {
						roles: { $arrayElemAt: ['$subscription.roles', 0] },
					},
				},
				{
					$unwind: {
						path: '$subscription',
						preserveNullAndEmptyArrays: true,
					},
				},
				{
					$project: {
						statusSortKey: 0,
					},
				},
			],
			{
				allowDiskUse: true,
			},
		);
	}

	async findPaginatedWithCaseInsensitiveName(query: Document, projection: Document, sort: Document, offset: number, count: number) {
		const [page] = await this.aggregate<{ sortedResults: IUser[]; totalCount: { total: number }[] }>([
			{
				$match: query,
			},
			{
				$project: projection,
			},
			{
				$addFields: {
					nameInsensitive: {
						$toLower: '$name',
					},
				},
			},
			{
				$facet: {
					sortedResults: [
						{
							$sort: sort,
						},
						{
							$skip: offset,
						},
						...(count !== 0 ? [{ $limit: count }] : []),
					],
					totalCount: [{ $group: { _id: null, total: { $sum: 1 } } }],
				},
			},
		]).toArray();
		return page;
	}

	findUsersByIdentifiers<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		{ usernames, ids, emails, ldapIds }: { usernames?: string[]; ids?: string[]; emails?: string[]; ldapIds?: string[] },
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const normalizedIds = (ids ?? []).filter(Boolean);
		const normalizedUsernames = (usernames ?? []).filter(Boolean);
		const normalizedEmails = (emails ?? []).map((e) => String(e).trim()).filter(Boolean);
		const normalizedLdapIds = (ldapIds ?? []).filter(Boolean);

		const or: Filter<IUser>[] = [];

		if (normalizedIds.length) {
			or.push({ _id: { $in: normalizedIds } });
		}
		if (normalizedUsernames.length) {
			or.push({ username: { $in: normalizedUsernames } });
		}
		if (normalizedEmails.length) {
			or.push({ 'emails.address': { $in: normalizedEmails } });
		}
		if (normalizedLdapIds.length) {
			or.push({ 'services.ldap.id': { $in: normalizedLdapIds } });
		}

		const query: Filter<IUser> = {
			active: true,
			$or: or,
		};

		return this.find<T, O>(query, options);
	}

	setAbacAttributesById(_id: IUser['_id'], attributes: NonNullable<IUser['abacAttributes']>) {
		return this.findOneAndUpdate({ _id }, { $set: { abacAttributes: attributes } }, { returnDocument: 'after' });
	}

	unsetAbacAttributesById(_id: IUser['_id']) {
		return this.findOneAndUpdate({ _id }, { $unset: { abacAttributes: 1 } }, { returnDocument: 'after' });
	}

	findActiveByRoomIds<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roomIds: IRoom['_id'][],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>({ active: true, __rooms: { $in: roomIds } }, options);
	}

	private activeByRoomIdAfterUsernameQuery(
		roomId: IRoom['_id'],
		{
			search,
			after,
			until,
			match,
		}: {
			search?: string;
			after?: Required<Pick<IUser, '_id' | 'username'>>;
			until?: Required<Pick<IUser, '_id' | 'username'>>;
			match?: Filter<IUser>;
		},
	): Filter<IUser> {
		const conditions: Filter<IUser>[] = [];

		if (search) {
			const regex = new RegExp(escapeRegExp(search), 'i');
			conditions.push({ $or: [{ username: regex }, { name: regex }] });
		}

		if (after) {
			const { _id, username } = after;
			conditions.push({ $or: [{ username: { $gt: username } }, { username, _id: { $gt: _id } }] });
		}

		if (until) {
			const { _id, username } = until;
			conditions.push({ $or: [{ username: { $lt: username } }, { username, _id: { $lte: _id } }] });
		}

		if (match) {
			conditions.push(match);
		}

		return { active: true, __rooms: roomId, ...(conditions.length > 0 && { $and: conditions }) };
	}

	findActiveByRoomIdAfterUsername<T extends Document = IUser>(
		roomId: IRoom['_id'],
		{ limit, ...range }: { search?: string; after?: Required<Pick<IUser, '_id' | 'username'>>; match?: Filter<IUser>; limit: number },
		options?: FindOptions<IUser>,
	): FindCursor<T> {
		return this.find<T>(this.activeByRoomIdAfterUsernameQuery(roomId, range), {
			...options,
			sort: { username: 1, _id: 1 },
			limit,
		});
	}

	countActiveByRoomIdAfterUsername(
		roomId: IRoom['_id'],
		range: {
			search?: string;
			after?: Required<Pick<IUser, '_id' | 'username'>>;
			until?: Required<Pick<IUser, '_id' | 'username'>>;
		} = {},
	): Promise<number> {
		return this.countDocuments(this.activeByRoomIdAfterUsernameQuery(roomId, range));
	}

	findOneByIdAndRoomId<T extends Document = IUser>(
		userId: IUser['_id'],
		roomId: IRoom['_id'],
		options?: FindOptions<IUser>,
	): Promise<T | null> {
		return this.findOne<T>({ _id: userId, __rooms: roomId }, options);
	}

	setCasExternalIdByUsername(username: string): Promise<IUser | null> {
		// #TODO: Remove regex based search
		const regex = new RegExp(`^${escapeRegExp(username)}$`, 'i');
		return this.findOneAndUpdate(
			{ username: regex },
			{ $set: { 'services.cas.external_id': username } },
			{ returnDocument: 'after', projection: usersDefaultFields },
		);
	}

	/**
	 * @param {string} uid
	 * @param {IRole['_id'][]} roles list of role ids
	 */
	addRolesByUserId(uid: string, roles: string | string[]) {
		if (!Array.isArray(roles)) {
			roles = [roles];
			if (process.env.NODE_ENV === 'development') {
				console.warn('[WARN] Users.addRolesByUserId: roles should be an array');
			}
		}

		const query = {
			_id: uid,
		};

		const update = {
			$addToSet: {
				roles: { $each: roles },
			},
		};
		return this.updateOne(query, update);
	}

	/**
	 * @param {IRole['_id'][]} roles list of role ids
	 * @param {null} scope the value for the role scope (room id) - not used in the users collection
	 */
	findUsersInRoles<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roles: IRole['_id'][] | IRole['_id'],
		_scope?: null,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			roles: { $in: ([] as string[]).concat(roles) },
		};

		return this.find<T, O>(query, options);
	}

	countUsersInRoles(roles: IRole['_id'][] | IRole['_id']) {
		roles = ([] as string[]).concat(roles);

		const query = {
			roles: { $in: roles },
		};

		return this.countDocuments(query);
	}

	findPaginatedUsersInRoles<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roles: IRole['_id'][] | IRole['_id'],
		options?: O,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>> {
		roles = ([] as string[]).concat(roles);

		const query = {
			roles: { $in: roles },
		};

		return this.findPaginated<T, O>(query, options);
	}

	findOneByUsername<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		username: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = { username };

		return this.findOne<T, O>(query, options);
	}

	findOneByIrcNick<O extends FindOptionsWithProjection<IUser> = FindOptionsWithProjection<IUser>>(
		nick: string,
		options?: O,
	): Promise<DocumentWithProjection<IUser, O> | null> {
		return this.findOne<IUser, O>({ 'profile.irc.nick': nick }, options);
	}

	setLocalIrcProfile(_id: IUser['_id'], nick: string) {
		return this.findOneAndUpdate(
			{ _id },
			{
				$set: {
					'profile.irc.fromIRC': false,
					'profile.irc.username': nick,
					'profile.irc.nick': nick,
					'profile.irc.hostname': 'rocket.chat',
				},
			},
			{ returnDocument: 'after' },
		);
	}

	loginIrcUser({ username, nick, host }: { username: string; nick: string; host: string }) {
		return this.findOneAndUpdate(
			{ 'profile.irc.username': username },
			{ $set: { 'status': UserStatus.ONLINE, 'profile.irc.nick': nick, 'profile.irc.hostname': host } },
			{ projection: { _id: 1 } },
		);
	}

	setIrcNick(_id: IUser['_id'], nick: string) {
		return this.updateOne({ _id }, { $set: { 'name': nick, 'profile.irc.nick': nick } });
	}

	findOneAgentById<T extends Document = ILivechatAgent, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		_id: IUser['_id'],
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = {
			_id,
			roles: 'livechat-agent',
		};

		return this.findOne<T, O>(query, options);
	}

	/**
	 * @param {IRole['_id'][] | IRole['_id']} roles the list of role ids
	 * @param {any} query
	 * @param {any} options
	 */
	findUsersInRolesWithQuery<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roles: IRole['_id'][] | IRole['_id'],
		query: Filter<IUser>,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		roles = ([] as string[]).concat(roles);

		Object.assign(query, { roles: { $in: roles } });

		return this.find<T, O>(query, options);
	}

	/**
	 * @param {IRole['_id'][] | IRole['_id']} roles the list of role ids
	 * @param {any} query
	 * @param {any} options
	 */
	findPaginatedUsersInRolesWithQuery<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roles: IRole['_id'][] | IRole['_id'],
		query: Filter<IUser>,
		options?: O,
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>> {
		roles = ([] as string[]).concat(roles);

		Object.assign(query, { roles: { $in: roles } });

		return this.findPaginated<T, O>(query, options);
	}

	findAgentsWithDepartments<T extends Document = ILivechatAgent>(
		role: IRole['_id'][] | IRole['_id'],
		query: Filter<IUser>,
		options?: FindOptions<IUser>,
	): Promise<{ sortedResults: (T & { departments: string[] })[]; totalCount: { total: number }[] }[]> {
		const roles = ([] as string[]).concat(role);

		Object.assign(query, { roles: { $in: roles } });

		const aggregate = [
			{
				$match: query,
			},
			{
				$lookup: {
					from: 'rocketchat_livechat_department_agents',
					localField: '_id',
					foreignField: 'agentId',
					as: 'departments',
				},
			},
			{
				$unwind: {
					path: '$departments',
					preserveNullAndEmptyArrays: true,
				},
			},
			{
				$group: {
					_id: '$_id',
					username: { $first: '$username' },
					status: { $first: '$status' },
					statusLivechat: { $first: '$statusLivechat' },
					name: { $first: '$name' },
					emails: { $first: '$emails' },
					livechat: { $first: '$livechat' },
					departments: { $push: '$departments.departmentId' },
				},
			},
			{
				$facet: {
					sortedResults: [{ $sort: options?.sort }, { $skip: options?.skip }, options?.limit && { $limit: options.limit }],
					totalCount: [{ $group: { _id: null, total: { $sum: 1 } } }],
				},
			},
		];

		return this.aggregate<{ sortedResults: (T & { departments: string[] })[]; totalCount: { total: number }[] }>(aggregate).toArray();
	}

	findOneByUsernameAndRoomIgnoringCase<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		username: string | RegExp,
		rid: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		if (typeof username === 'string') {
			username = new RegExp(`^${escapeRegExp(username)}$`, 'i');
		}

		const query = {
			__rooms: rid,
			username,
		};

		return this.findOne<T, O>(query, options);
	}

	findOneByIdAndLoginHashedToken<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		_id: IUser['_id'],
		token: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = {
			_id,
			'services.resume.loginTokens.hashedToken': token,
		};

		return this.findOne<T, O>(query, options);
	}

	findByActiveUsersExcept<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		searchTerm: string,
		exceptions: string[],
		options?: O,
		searchFields?: string[],
		extraQuery: Filter<IUser>[] = [],
		{ startsWith = false, endsWith = false } = {},
	): FindCursor<DocumentWithProjection<T, O>> {
		if (exceptions == null) {
			exceptions = [];
		}
		if (options == null) {
			// `{}` is not assignable to `O` (a caller could pin it to a narrower type), but under-projecting only
			// ever returns more fields than the declared type claims
			options = {} as O;
		}
		if (!Array.isArray(exceptions)) {
			exceptions = [exceptions];
		}

		const termRegex = new RegExp((startsWith ? '^' : '') + escapeRegExp(searchTerm) + (endsWith ? '$' : ''), 'i');

		const orStmt = (searchFields || []).reduce(
			(acc, el) => {
				acc.push({ [el.trim()]: termRegex });
				return acc;
			},
			[] as Record<string, RegExp>[],
		);

		const query = {
			$and: [
				{
					active: true,
					username: {
						$exists: true,
						...(exceptions.length > 0 && { $nin: exceptions }),
					},
					// if the search term is empty, don't need to have the $or statement (because it would be an empty regex)
					...(searchTerm && orStmt.length > 0 && { $or: orStmt }),
				},
				...extraQuery,
			],
		};

		return this.find<T, O>(query, options);
	}

	findPaginatedByActiveUsersExcept<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		searchTerm: string,
		exceptions?: string[],
		options?: O,
		searchFields: string[] = [],
		extraQuery: Filter<IUser>[] = [],
		{ startsWith = false, endsWith = false } = {},
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>> {
		if (exceptions == null) {
			exceptions = [];
		}
		if (options == null) {
			// `{}` is not assignable to `O` (a caller could pin it to a narrower type), but under-projecting only
			// ever returns more fields than the declared type claims
			options = {} as O;
		}
		if (!Array.isArray(exceptions)) {
			exceptions = [exceptions];
		}

		const termRegex = new RegExp((startsWith ? '^' : '') + escapeRegExp(searchTerm) + (endsWith ? '$' : ''), 'i');

		const orStmt = (searchFields || []).reduce(
			(acc, el) => {
				acc.push({ [el.trim()]: termRegex });
				return acc;
			},
			[] as Record<string, RegExp>[],
		);

		const query = {
			$and: [
				{
					active: true,
					username: {
						$exists: true,
						...(exceptions.length > 0 && { $nin: exceptions }),
					},
					// if the search term is empty, don't need to have the $or statement (because it would be an empty regex)
					...(searchTerm && orStmt.length > 0 && { $or: orStmt }),
				},
				...extraQuery,
			],
		};

		return this.findPaginated<T, O>(query, options);
	}

	findPaginatedByActiveLocalUsersExcept<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		searchTerm: string,
		exceptions?: string[],
		options?: O,
		forcedSearchFields?: string[],
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>> {
		const extraQuery = [{ federated: { $ne: true } }];
		return this.findPaginatedByActiveUsersExcept<T, O>(searchTerm, exceptions, options, forcedSearchFields, extraQuery);
	}

	findPaginatedByActiveExternalUsersExcept<
		T extends Document = IUser,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		searchTerm: string,
		exceptions?: string[],
		options?: O,
		forcedSearchFields?: string[],
	): FindPaginated<FindCursor<DocumentWithProjection<T, O>>> {
		const extraQuery = [{ federated: true }];
		return this.findPaginatedByActiveUsersExcept<T, O>(searchTerm, exceptions, options, forcedSearchFields, extraQuery);
	}

	findActive<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		query: Filter<IUser>,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		Object.assign(query, { active: true });

		return this.find<T, O>(query, options);
	}

	findActiveByIds<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userIds: IUser['_id'][],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			_id: { $in: userIds },
			active: true,
		};

		return this.find<T, O>(query, options);
	}

	findActiveByIdsOrUsernames<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userIds: IUser['_id'][],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			$or: [{ _id: { $in: userIds } }, { username: { $in: userIds } }],
			active: true,
		};

		return this.find<T, O>(query, options);
	}

	findByIds<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userIds: IUser['_id'][],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			_id: { $in: userIds },
		};

		return this.find<T, O>(query, options);
	}

	findOneByImportId<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		_id: IUser['_id'],
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		return this.findOne<T, O>({ importIds: _id }, options);
	}

	findOneByUsernameIgnoringCase<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		username: IUser['username'],
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		if (!username) {
			throw new Error('invalid username');
		}

		const query = { username };

		// safe to merge into `O`: only `O['projection']` feeds the return type, and it survives the spread.
		// note the model's `collation` wins over a caller-supplied one, so the lookup stays case insensitive.
		return this.findOne<T, O>(query, {
			...options,
			collation: { locale: 'en', strength: 2 }, // Case insensitive
		} as unknown as O);
	}

	findOneLocalByUsernameIgnoringCase<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		username: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = { username, federated: { $ne: true } };

		return this.findOne<T, O>(query, { ...options, collation: { locale: 'en', strength: 2 } } as unknown as O);
	}

	findOneByUsernameIgnoringCaseExceptId<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		username: string,
		exceptUserId: IUser['_id'],
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = { username, _id: { $ne: exceptUserId } };

		// safe to merge into `O`: only `O['projection']` feeds the return type, and it survives the spread.
		// note the model's `collation` wins over a caller-supplied one, so the lookup stays case insensitive.
		return this.findOne<T, O>(query, {
			...options,
			collation: { locale: 'en', strength: 2 }, // Case insensitive
		} as unknown as O);
	}

	findOneWithoutLDAPByUsernameIgnoringCase<
		T extends Document = IUser,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(username: string, options?: O): Promise<DocumentWithProjection<T, O> | null> {
		const expression = new RegExp(`^${escapeRegExp(username)}$`, 'i');

		const query = {
			'username': expression,
			'services.ldap': {
				$exists: false,
			},
		};

		return this.findOne<T, O>(query, options);
	}

	async findOneByLDAPId<T extends Document = IUser>(id: string, attribute?: string) {
		const query = {
			'services.ldap.id': id,
			...(attribute && { 'services.ldap.idAttribute': attribute }),
		};

		return this.findOne<T>(query);
	}

	async findOneByAppId<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		appId: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = { appId };

		return this.findOne<T, O>(query, options);
	}

	findLDAPUsers<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = { ldap: true };

		return this.find<T, O>(query, options);
	}

	findActiveLDAPUsersExceptIds<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userIds: IUser['_id'][],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			ldap: true,
			active: true,
			_id: {
				$nin: userIds,
			},
		};

		return this.find<T, O>(query, options);
	}

	findActiveLDAPUsersByIds<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userIds: IUser['_id'][],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			ldap: true,
			active: true,
			_id: {
				$in: userIds,
			},
		};

		return this.find<T, O>(query, options);
	}

	findConnectedLDAPUsers<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			'ldap': true,
			'services.resume.loginTokens': {
				$exists: true,
				$ne: [],
			},
		};

		return this.find<T, O>(query, options);
	}

	isUserInRole(userId: IUser['_id'], roleId: IRole['_id']) {
		const query = {
			_id: userId,
			roles: roleId,
		};

		return this.findOne<Pick<IUser, 'roles' | '_id'>>(query, { projection: { roles: 1 } });
	}

	async getNextLeastBusyAgent(
		department?: string,
		ignoreAgentId?: string,
		isEnabledWhenAgentIdle?: boolean,
		ignoreUsernames?: string[],
		acceptChatsWithNoAgents?: boolean,
	): Promise<{ agentId: string; username?: string; lastRoutingTime?: Date; count: number; departments?: any[] }> {
		const match = queryAvailableAgentsForSelection(
			{ ...(ignoreAgentId && { _id: { $ne: ignoreAgentId } }), ...(ignoreUsernames?.length && { username: { $nin: ignoreUsernames } }) },
			isEnabledWhenAgentIdle,
			acceptChatsWithNoAgents,
		);

		const departmentFilter = department
			? [
					{
						$lookup: {
							from: 'rocketchat_livechat_department_agents',
							let: { userId: '$_id' },
							pipeline: [
								{
									$match: {
										$expr: {
											$and: [{ $eq: ['$$userId', '$agentId'] }, { $eq: ['$departmentId', department] }],
										},
									},
								},
							],
							as: 'department',
						},
					},
					{
						$match: { department: { $size: 1 } },
					},
				]
			: [];

		const aggregate: Document[] = [
			{ $match: match },
			...departmentFilter,
			{
				$lookup: {
					from: 'rocketchat_subscription',
					let: { id: '$_id' },
					pipeline: [
						{
							$match: {
								$expr: {
									$and: [
										{ $eq: ['$u._id', '$$id'] },
										{ $eq: ['$open', true] },
										{ $ne: ['$onHold', true] },
										{ ...(department && { $eq: ['$department', department] }) },
									],
								},
							},
						},
					],
					as: 'subs',
				},
			},
			{
				$project: {
					agentId: '$_id',
					username: 1,
					lastRoutingTime: 1,
					count: { $size: '$subs' },
				},
			},
			{ $sort: { count: 1, lastRoutingTime: 1, username: 1 } },
			{ $limit: 1 },
		];

		const [agent] = await this.aggregate<{ agentId: string; username?: string; lastRoutingTime?: Date; count: number }>(
			aggregate,
		).toArray();
		if (agent) {
			await this.setLastRoutingTime(agent.agentId);
		}

		return agent;
	}

	async getLastAvailableAgentRouted(
		department?: string,
		ignoreAgentId?: string,
		isEnabledWhenAgentIdle?: boolean,
		ignoreUsernames?: string[],
		acceptChatsWithNoAgents?: boolean,
	): Promise<{ agentId: string; username?: string; lastRoutingTime?: Date; departments?: any[] }> {
		const match = queryAvailableAgentsForSelection(
			{ ...(ignoreAgentId && { _id: { $ne: ignoreAgentId } }), ...(ignoreUsernames?.length && { username: { $nin: ignoreUsernames } }) },
			isEnabledWhenAgentIdle,
			acceptChatsWithNoAgents,
		);
		const departmentFilter = department
			? [
					{
						$lookup: {
							from: 'rocketchat_livechat_department_agents',
							let: { userId: '$_id' },
							pipeline: [
								{
									$match: {
										$expr: {
											$and: [{ $eq: ['$$userId', '$agentId'] }, { $eq: ['$departmentId', department] }],
										},
									},
								},
							],
							as: 'department',
						},
					},
					{
						$match: { department: { $size: 1 } },
					},
				]
			: [];

		const aggregate: Document[] = [
			{ $match: match },
			...departmentFilter,
			{ $project: { agentId: '$_id', username: 1, lastRoutingTime: 1 } },
			{ $sort: { lastRoutingTime: 1, username: 1 } },
		];

		aggregate.push({ $limit: 1 });

		const [agent] = await this.aggregate<{ agentId: string; username?: string; lastRoutingTime?: Date }>(aggregate).toArray();
		if (agent) {
			await this.setLastRoutingTime(agent.agentId);
		}

		return agent;
	}

	async setLastRoutingTime(userId: IUser['_id']) {
		const result = await this.findOneAndUpdate(
			{ _id: userId },
			{
				$set: {
					lastRoutingTime: new Date(),
				},
			},
			{ returnDocument: 'after' },
		);
		return result;
	}

	setLivechatStatusIf(
		userId: IUser['_id'],
		status: ILivechatAgentStatus,
		conditions: Filter<IUser> = {},
		extraFields: UpdateFilter<IUser>['$set'] = {},
	) {
		// TODO: Create class Agent
		const query: Filter<IUser> = {
			_id: userId,
			...conditions,
		};

		const update = {
			$set: {
				statusLivechat: status,
				...extraFields,
			},
		};

		return this.updateOne(query, update);
	}

	async getAgentAndAmountOngoingChats(
		userId: IUser['_id'],
		departmentId?: string,
	): Promise<{
		agentId: string;
		username?: string;
		lastAssignTime?: Date;
		lastRoutingTime?: Date;
		queueInfo: { chats: number; chatsForDepartment?: number };
	}> {
		const aggregate = [
			{
				$match: {
					_id: userId,
					statusLivechat: 'available',
					roles: 'livechat-agent',
				},
			},
			{
				$lookup: {
					from: 'rocketchat_subscription',
					localField: '_id',
					foreignField: 'u._id',
					as: 'subs',
				},
			},
			{
				$project: {
					'agentId': '$_id',
					'username': 1,
					'lastAssignTime': 1,
					'lastRoutingTime': 1,
					'queueInfo.chats': {
						$size: {
							$filter: {
								input: '$subs',
								as: 'sub',
								cond: {
									$and: [{ $eq: ['$$sub.t', 'l'] }, { $eq: ['$$sub.open', true] }, { $ne: ['$$sub.onHold', true] }],
								},
							},
						},
					},
					...(departmentId
						? {
								'queueInfo.chatsForDepartment': {
									$size: {
										$filter: {
											input: '$subs',
											as: 'sub',
											cond: {
												$and: [
													{ $eq: ['$$sub.t', 'l'] },
													{ $eq: ['$$sub.open', true] },
													{ $ne: ['$$sub.onHold', true] },
													{ $eq: ['$$sub.department', departmentId] },
												],
											},
										},
									},
								},
							}
						: {}),
				},
			},
			{ $sort: { 'queueInfo.chats': 1, 'lastAssignTime': 1, 'lastRoutingTime': 1, 'username': 1 } },
		];

		const [agent] = await this.aggregate<{
			agentId: string;
			username?: string;
			lastAssignTime?: Date;
			lastRoutingTime?: Date;
			queueInfo: { chats: number };
		}>(aggregate).toArray();
		return agent;
	}

	async acquireAgentLock(agentId: IUser['_id'], lockTime: Date, lockTimeoutMs = 5000): Promise<boolean> {
		const result = await this.updateOne(
			{
				_id: agentId,
				$or: [{ agentLocked: { $exists: false } }, { agentLockedAt: { $lt: new Date(Date.now() - lockTimeoutMs) } }],
			},
			{
				$set: {
					agentLocked: true,
					agentLockedAt: lockTime,
				},
			},
		);

		return result.modifiedCount > 0;
	}

	async releaseAgentLock(agentId: IUser['_id'], lockTime: Date): Promise<boolean> {
		const result = await this.updateOne(
			{
				_id: agentId,
				agentLocked: true,
				agentLockedAt: lockTime,
			},
			{
				$unset: {
					agentLocked: 1,
					agentLockedAt: 1,
				},
			},
		);

		return result.modifiedCount > 0;
	}

	findAllResumeTokensByUserId(userId: IUser['_id']): Promise<{ tokens: IMeteorLoginToken[] }[]> {
		return this.aggregate<{ tokens: IMeteorLoginToken[] }>([
			{
				$match: {
					_id: userId,
				},
			},
			{
				$project: {
					tokens: {
						$filter: {
							input: '$services.resume.loginTokens',
							as: 'token',
							cond: {
								$ne: ['$$token.type', 'personalAccessToken'],
							},
						},
					},
				},
			},
			{ $unwind: '$tokens' },
			{ $sort: { 'tokens.when': 1 } },
			{ $group: { _id: '$_id', tokens: { $push: '$tokens' } } },
		]).toArray();
	}

	findActiveByUsernameOrNameRegexWithExceptionsAndConditions<
		T extends Document = IUser,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(
		termRegex: { $regex: string; $options: string } | RegExp,
		exceptions?: string[],
		conditions?: Filter<IUser>,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		if (exceptions == null) {
			exceptions = [];
		}
		if (conditions == null) {
			conditions = {};
		}
		if (options == null) {
			// `{}` is not assignable to `O` (a caller could pin it to a narrower type), but under-projecting only
			// ever returns more fields than the declared type claims
			options = {} as O;
		}
		if (!Array.isArray(exceptions)) {
			exceptions = [exceptions];
		}

		const query = {
			$or: [
				{
					username: termRegex,
				},
				{
					name: termRegex,
				},
				{
					nickname: termRegex,
				},
			],
			active: true,
			type: {
				$in: ['user', 'bot'],
			},
			$and: [
				{
					username: {
						$exists: true,
					},
				},
				{
					username: {
						$nin: exceptions,
					},
				},
				{
					...conditions,
				},
			],
		};

		return this.find<T, O>(query, options);
	}

	countAllAgentsStatus({
		departmentId,
	}: {
		departmentId?: string;
	}): Promise<{ offline: number; away: number; busy: number; available: number }[]> {
		const match: Document = {
			$match: {
				roles: { $in: ['livechat-agent'] },
			},
		};
		const group: Document = {
			$group: {
				_id: null,
				offline: {
					$sum: {
						$cond: [
							{
								$or: [
									{
										$and: [{ $eq: ['$status', 'offline'] }, { $eq: ['$statusLivechat', 'available'] }],
									},
									{ $eq: ['$statusLivechat', 'not-available'] },
								],
							},
							1,
							0,
						],
					},
				},
				away: {
					$sum: {
						$cond: [
							{
								$and: [{ $eq: ['$status', 'away'] }, { $eq: ['$statusLivechat', 'available'] }],
							},
							1,
							0,
						],
					},
				},
				busy: {
					$sum: {
						$cond: [
							{
								$and: [{ $eq: ['$status', 'busy'] }, { $eq: ['$statusLivechat', 'available'] }],
							},
							1,
							0,
						],
					},
				},
				available: {
					$sum: {
						$cond: [
							{
								$and: [{ $eq: ['$status', 'online'] }, { $eq: ['$statusLivechat', 'available'] }],
							},
							1,
							0,
						],
					},
				},
			},
		};
		const lookup: Document = {
			$lookup: {
				from: 'rocketchat_livechat_department_agents',
				localField: '_id',
				foreignField: 'agentId',
				as: 'departments',
			},
		};
		const unwind: Document = {
			$unwind: {
				path: '$departments',
				preserveNullAndEmptyArrays: true,
			},
		};
		const departmentsMatch: Document = {
			$match: {
				'departments.departmentId': departmentId,
			},
		};
		const params = [match];
		if (departmentId && departmentId !== 'undefined') {
			params.push(lookup);
			params.push(unwind);
			params.push(departmentsMatch);
		}
		params.push(group);
		return this.aggregate<{ offline: number; away: number; busy: number; available: number }>(params).toArray();
	}

	getTotalOfRegisteredUsersByDate({
		start,
		end,
		options = {},
	}: {
		start: Date;
		end: Date;
		options?: { count?: number; sort?: Record<string, 1 | -1> };
	}): Promise<{ date: string; users: number; type: 'users' }[]> {
		const params: Document[] = [
			{
				$match: {
					createdAt: { $gte: start, $lte: end },
					roles: { $ne: 'anonymous' },
				},
			},
			{
				$group: {
					_id: {
						$concat: [{ $substr: ['$createdAt', 0, 4] }, { $substr: ['$createdAt', 5, 2] }, { $substr: ['$createdAt', 8, 2] }],
					},
					users: { $sum: 1 },
				},
			},
			{
				$group: {
					_id: '$_id',
					users: { $sum: '$users' },
				},
			},
			{
				$project: {
					_id: 0,
					date: '$_id',
					users: 1,
					type: 'users',
				},
			},
		];
		if (options.sort) {
			params.push({ $sort: options.sort });
		}
		if (options.count) {
			params.push({ $limit: options.count });
		}
		return this.aggregate<{ date: string; users: number; type: 'users' }>(params).toArray();
	}

	getUserLanguages(): Promise<{ _id: string; total: number }[]> {
		const pipeline = [
			{
				$match: {
					language: {
						$exists: true,
						$ne: '',
					},
				},
			},
			{
				$group: {
					_id: '$language',
					total: { $sum: 1 },
				},
			},
		];

		return this.aggregate<{ _id: string; total: number }>(pipeline).toArray();
	}

	updateStatusText(_id: IUser['_id'], statusText: string, options?: UpdateOptions) {
		const update = {
			$set: {
				statusText,
			},
		};

		return this.updateOne({ _id }, update, { session: options?.session });
	}

	findExpiredStatuses() {
		return this.find<
			Pick<
				IUser,
				| '_id'
				| 'username'
				| 'type'
				| 'roles'
				| 'status'
				| 'statusDefault'
				| 'statusSource'
				| 'statusText'
				| 'statusExpiresAt'
				| 'statusConnection'
				| 'statusId'
				| 'previousState'
			>
		>(
			{ statusExpiresAt: { $lt: new Date() } },
			{
				projection: {
					username: 1,
					type: 1,
					roles: 1,
					status: 1,
					statusDefault: 1,
					statusSource: 1,
					statusText: 1,
					statusExpiresAt: 1,
					statusConnection: 1,
					statusId: 1,
					previousState: 1,
				},
				sort: { statusExpiresAt: 1 },
			},
		);
	}

	findNextStatusExpiration() {
		return this.findOne<Pick<IUser, '_id' | 'statusExpiresAt'>>(
			{ statusExpiresAt: { $exists: true } },
			{ projection: { _id: 1, statusExpiresAt: 1 }, sort: { statusExpiresAt: 1 } },
		);
	}

	updatePresenceAndStatus(userId: IUser['_id'], values: Record<string, unknown>, clear?: string[], extraFilter?: Filter<IUser>) {
		const $unset = clear?.length ? Object.fromEntries(clear.map((field) => [field, '' as const])) : undefined;

		return this.findOneAndUpdate(
			{
				...extraFilter,
				_id: userId,
			},
			{
				$set: values,
				...($unset && { $unset }),
			},
			{
				returnDocument: 'after',
				projection: {
					_id: 1,
					username: 1,
					name: 1,
					status: 1,
					statusText: 1,
					statusSource: 1,
					statusExpiresAt: 1,
					roles: 1,
					xmppFederation: 1,
				},
			},
		);
	}

	updateStatusByAppId(appId: string, status: UserStatus) {
		const query = {
			appId,
			status: { $ne: status },
		};

		const update = {
			$set: {
				status,
			},
		};

		return this.updateMany(query, update);
	}

	/**
	 * @param {string} userId
	 * @param {object} status
	 * @param {string} status.status
	 * @param {string} status.statusConnection
	 * @param {string} [status.statusDefault]
	 * @param {string} [status.statusText]
	 */
	updateStatusById(
		userId: IUser['_id'],
		{
			statusDefault,
			status,
			statusConnection,
			statusText,
		}: { statusDefault?: UserStatus; status: UserStatus; statusConnection: UserStatus; statusText?: string },
	) {
		const query = {
			_id: userId,
		};

		const update = {
			$set: {
				status,
				statusConnection,
				...(statusDefault && { statusDefault }),
				...(statusText && {
					statusText: String(statusText).trim().substr(0, 120),
				}),
			},
		};

		// We don't want to update the _updatedAt field on this operation,
		// so we can check if the status update triggered a change
		return this.updateOneWithoutTimestamp(query, update);
	}

	openAgentsBusinessHoursByBusinessHourId(businessHourIds: string[]) {
		const query = {
			roles: 'livechat-agent',
		};

		const update = {
			$addToSet: {
				openBusinessHours: { $each: businessHourIds },
			},
		};

		return this.updateMany(query, update);
	}

	openAgentBusinessHoursByBusinessHourIdsAndAgentId(businessHourIds: string[], agentId: IUser['_id']) {
		const query = {
			_id: agentId,
			roles: 'livechat-agent',
		};

		const update = {
			$addToSet: {
				openBusinessHours: { $each: businessHourIds },
			},
		};

		return this.updateOne(query, update);
	}

	addBusinessHourByAgentIds(agentIds: IUser['_id'][] = [], businessHourId: string) {
		const query = {
			_id: { $in: agentIds },
			roles: 'livechat-agent',
		};

		const update = {
			$addToSet: {
				openBusinessHours: businessHourId,
			},
		};

		return this.updateMany(query, update);
	}

	findOnlineButNotAvailableAgents<T extends Document = ILivechatAgent>(userIds?: IUser['_id'][]) {
		const query = {
			...(userIds && { _id: { $in: userIds } }),
			roles: 'livechat-agent',
			// Exclude away users
			status: UserStatus.ONLINE,
			// Exclude users that are already available, maybe due to other business hour
			statusLivechat: ILivechatAgentStatus.NOT_AVAILABLE,
		};

		return this.find<T>(query);
	}

	removeBusinessHourByAgentIds(agentIds: IUser['_id'][] = [], businessHourId: string) {
		const query = {
			_id: { $in: agentIds },
			roles: 'livechat-agent',
		};

		const update = {
			$pull: {
				openBusinessHours: businessHourId,
			},
		};

		return this.updateMany(query, update);
	}

	closeAgentsBusinessHoursByBusinessHourIds(businessHourIds: string[]) {
		const query = {
			roles: 'livechat-agent',
		};

		const update = {
			$pull: {
				openBusinessHours: { $in: businessHourIds },
			},
		};

		return this.updateMany(query, update);
	}

	findAgentsAvailableWithoutBusinessHours(userIds: IUser['_id'][] = []) {
		return this.find<Pick<ILivechatAgent, '_id' | 'openBusinessHours'>>(
			{
				$or: [{ openBusinessHours: { $exists: false } }, { openBusinessHours: { $size: 0 } }],
				$and: [{ roles: 'livechat-agent' }, { roles: { $ne: 'bot' } }],
				// exclude deactivated users
				active: true,
				// Avoid unnecessary updates
				statusLivechat: ILivechatAgentStatus.AVAILABLE,
				...(Array.isArray(userIds) && userIds.length > 0 && { _id: { $in: userIds } }),
			},
			{
				projection: { openBusinessHours: 1 },
			},
		);
	}

	setLivechatStatusActiveBasedOnBusinessHours(userId: IUser['_id']) {
		const query = {
			_id: userId,
			statusDefault: { $ne: UserStatus.OFFLINE },
			openBusinessHours: {
				$exists: true,
				$not: { $size: 0 },
			},
		};

		const update = {
			$set: {
				statusLivechat: ILivechatAgentStatus.AVAILABLE,
			},
		};

		return this.updateOne(query, update);
	}

	async isAgentWithinBusinessHours(agentId: IUser['_id']) {
		const query = {
			_id: agentId,
			$or: [
				{
					openBusinessHours: {
						$exists: true,
						$not: { $size: 0 },
					},
				},
				{
					// Bots can ignore Business Hours and be always available
					roles: 'bot',
				},
			],
		};
		return (await this.countDocuments(query)) > 0;
	}

	removeBusinessHoursFromAllUsers() {
		const query = {
			roles: 'livechat-agent',
			openBusinessHours: {
				$exists: true,
			},
		};

		const update = {
			$unset: {
				openBusinessHours: 1 as const,
			},
		};

		return this.updateMany(query, update);
	}

	resetTOTPById(userId: IUser['_id']) {
		return this.updateOne(
			{
				'_id': userId,
				'services.totp': { $exists: true },
			},
			{
				$unset: {
					'services.totp': 1,
				},
			},
		);
	}

	/** Signal changes to session ownership and validity without streaming credentials. */
	watchLoginChanges(): ChangeStream<IUser> {
		const path = /^(?:active|username|services(?:\.resume(?:\.(?:loginTokens|matrixSuspended)(?:\..*)?)?)?)$/;
		return this.watch([
			{ $match: { operationType: { $in: ['update', 'replace', 'delete'] } } },
			{ $set: { changed: { $objectToArray: '$updateDescription.updatedFields' } } },
			{
				$match: {
					$or: [
						{ operationType: { $in: ['delete', 'replace'] } },
						{ 'changed.k': path },
						{ 'updateDescription.removedFields': path },
						{ 'updateDescription.truncatedArrays.field': path },
					],
				},
			},
			{
				$project: {
					'operationType': 1,
					'documentKey': 1,
					'updateDescription.updatedFields.username': 1,
					'updateDescription.removedFields': 1,
				},
			},
		]);
	}

	unsetOneLoginToken(_id: IUser['_id'], token: string) {
		const update = {
			$pull: {
				'services.resume.loginTokens': { hashedToken: token },
			},
		};

		return this.updateOneWithoutTimestamp({ _id }, update);
	}

	unsetOneLoginTokenHashedOrPlain(_id: IUser['_id'], token: string) {
		return this.updateOneWithoutTimestamp(
			{ _id },
			{ $pull: { 'services.resume.loginTokens': { $or: [{ hashedToken: token }, { token }] } } },
		);
	}

	findOneByHashedResumeToken(hashedToken: string): Promise<Pick<IUser, '_id' | 'services'> | null> {
		return this.findOne<Pick<IUser, '_id' | 'services'>>(
			{ 'services.resume.loginTokens.hashedToken': hashedToken },
			{ projection: { 'services.resume.loginTokens.$': 1 } },
		);
	}

	findOneByHashedOrPlainResumeToken(hashedToken: string, token: string): Promise<Pick<IUser, '_id' | 'services'> | null> {
		return this.findOne<Pick<IUser, '_id' | 'services'>>(
			{ $or: [{ 'services.resume.loginTokens.hashedToken': hashedToken }, { 'services.resume.loginTokens.token': token }] },
			{ projection: { 'services.resume.loginTokens': 1 } },
		);
	}

	addHashedResumeToken(userId: IUser['_id'], token: string, loginToken: { hashedToken: string; when: Date | number }) {
		return this.updateOneWithoutTimestamp(
			{ '_id': userId, 'services.resume.loginTokens.token': token },
			{ $addToSet: { 'services.resume.loginTokens': loginToken } },
		);
	}

	removePlainResumeToken(userId: IUser['_id'], token: string) {
		return this.updateOneWithoutTimestamp({ _id: userId }, { $pull: { 'services.resume.loginTokens': { token } } });
	}

	setBcryptPasswordHash(userId: IUser['_id'], hash: string) {
		return this.updateOneWithoutTimestamp({ _id: userId }, { $set: { 'services.password.bcrypt': hash } });
	}

	addLoginToken(userId: IUser['_id'], loginToken: IMeteorLoginToken) {
		return this.updateOneWithoutTimestamp(
			{ _id: userId },
			{
				$addToSet: {
					'services.resume.loginTokens': loginToken,
				},
			},
		);
	}

	enrollMatrixLogin(uid: string, hashedToken: string, { deviceId, userId, publicKey }: IMatrixLoginBinding, cutoff: Date) {
		return this.updateOneWithoutTimestamp(matrixLoginTarget(uid, hashedToken, deviceId, cutoff, 0), {
			$set: { 'services.resume.loginTokens.$.matrixDevice': { deviceId, userId, publicKey } },
		});
	}

	resumeMatrixLogin(uid: string, hashedToken: string, { deviceId, userId, publicKey }: IMatrixLoginBinding, cutoff: Date) {
		const binding = { deviceId, userId, publicKey };
		const remainingLogins = {
			$filter: { input: '$services.resume.loginTokens', cond: { $ne: ['$$this.matrixDevice.deviceId', { $literal: deviceId }] } },
		};
		return this.updateOneWithoutTimestamp(
			{
				...matrixLoginTarget(uid, hashedToken, deviceId, cutoff, 1),
				$or: [
					{ 'services.resume.matrixSuspended': { $elemMatch: binding } },
					{
						'services.resume.loginTokens': {
							$elemMatch: {
								...expiredLogin(cutoff),
								'matrixDevice.deviceId': deviceId,
								'matrixDevice.userId': userId,
								'matrixDevice.publicKey': publicKey,
							},
						},
					},
				],
			},
			[
				{
					$set: {
						'services.resume.loginTokens': {
							$map: {
								input: remainingLogins,
								in: {
									$cond: [
										{ $eq: ['$$this.hashedToken', { $literal: hashedToken }] },
										{ $mergeObjects: ['$$this', { matrixDevice: { $literal: binding } }] },
										'$$this',
									],
								},
							},
						},
						'services.resume.matrixSuspended': {
							$filter: {
								input: { $ifNull: ['$services.resume.matrixSuspended', []] },
								cond: { $ne: ['$$this.deviceId', { $literal: deviceId }] },
							},
						},
					},
				},
			],
		);
	}

	removeSuspendedMatrixDevice(uid: string, deviceId: string) {
		return this.updateOneWithoutTimestamp({ _id: uid }, { $pull: { 'services.resume.matrixSuspended': { deviceId } } });
	}

	findWithLoginTokensOlderThan<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		date: Date,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>({ 'services.resume.loginTokens': { $elemMatch: expiredLogin(date) } }, options);
	}

	removeLoginTokensOlderThan(date: Date) {
		// Older Meteor logins use millisecond timestamps instead of dates.
		const expired = {
			$and: [
				{ $ne: ['$$this.type', 'personalAccessToken'] },
				{
					$cond: [
						{ $isNumber: '$$this.when' },
						{ $lt: ['$$this.when', +date] },
						{ $and: [{ $eq: [{ $type: '$$this.when' }, 'date'] }, { $lt: ['$$this.when', date] }] },
					],
				},
			],
		};
		const bindings = {
			$map: {
				input: {
					$filter: {
						input: '$services.resume.loginTokens',
						cond: {
							$and: [
								expired,
								{ $eq: [{ $type: '$$this.matrixDevice.deviceId' }, 'string'] },
								{ $eq: [{ $type: '$$this.matrixDevice.userId' }, 'string'] },
								{ $eq: [{ $type: '$$this.matrixDevice.publicKey' }, 'string'] },
							],
						},
					},
				},
				in: { deviceId: '$$this.matrixDevice.deviceId', userId: '$$this.matrixDevice.userId', publicKey: '$$this.matrixDevice.publicKey' },
			},
		};
		return this.updateManyWithoutTimestamp({ 'services.resume.loginTokens': { $elemMatch: expiredLogin(date) } }, [
			{
				$set: {
					'services.resume.loginTokens': { $filter: { input: '$services.resume.loginTokens', cond: { $not: [expired] } } },
					'services.resume.matrixSuspended': {
						$let: {
							vars: { bindings },
							in: {
								$cond: [
									{ $and: [{ $eq: ['$active', true] }, { $gt: [{ $size: '$$bindings' }, 0] }] },
									{ $concatArrays: [{ $ifNull: ['$services.resume.matrixSuspended', []] }, '$$bindings'] },
									'$services.resume.matrixSuspended',
								],
							},
						},
					},
				},
			},
		]);
	}

	unsetPasswordResetTokensOlderThan(date: Date) {
		return this.updateManyWithoutTimestamp(
			{
				$and: [
					{ $or: [{ 'services.password.reset.reason': 'reset' }, { 'services.password.reset.reason': { $exists: false } }] },
					{ $or: [{ 'services.password.reset.when': { $lt: date } }, { 'services.password.reset.when': { $lt: +date } }] },
				],
			},
			{ $unset: { 'services.password.reset': 1 } },
		);
	}

	unsetPasswordEnrollTokensOlderThan(date: Date) {
		return this.updateManyWithoutTimestamp(
			{
				'services.password.enroll.reason': 'enroll',
				'$or': [{ 'services.password.enroll.when': { $lt: date } }, { 'services.password.enroll.when': { $lt: +date } }],
			},
			{ $unset: { 'services.password.enroll': 1 } },
		);
	}

	removeEmailVerificationTokensOlderThan(date: Date) {
		return this.updateManyWithoutTimestamp(
			{
				$or: [{ 'services.email.verificationTokens.when': { $lt: date } }, { 'services.email.verificationTokens.when': { $lt: +date } }],
			},
			{ $pull: { 'services.email.verificationTokens': { $or: [{ when: { $lt: date } }, { when: { $lt: +date } }] } } },
		);
	}

	unsetLoginTokens(userId: IUser['_id']) {
		return this.updateOneWithoutTimestamp(
			{
				_id: userId,
			},
			{
				$set: {
					'services.resume.loginTokens': [],
				},
				$unset: { 'services.resume.matrixSuspended': 1 },
			},
		);
	}

	removeNonPATLoginTokensExcept(userId: IUser['_id'], authToken: string) {
		return this.updateOneWithoutTimestamp(
			{
				_id: userId,
			},
			{
				$pull: {
					'services.resume.loginTokens': {
						when: { $exists: true },
						hashedToken: { $ne: authToken },
					},
				},
				$unset: { 'services.resume.matrixSuspended': 1 },
			},
		);
	}

	removeNonLoginTokensExcept(userId: IUser['_id'], authToken: string) {
		return this.updateOneWithoutTimestamp(
			{
				_id: userId,
			},
			{
				$pull: {
					'services.resume.loginTokens': {
						hashedToken: { $ne: authToken },
					},
				},
				$unset: { 'services.resume.matrixSuspended': 1 },
			},
		);
	}

	removeRoomsByRoomIdsAndUserId(rids: IRoom['_id'][], userId: IUser['_id']) {
		return this.updateMany(
			{
				_id: userId,
				__rooms: { $in: rids },
			},
			{
				$pullAll: { __rooms: rids },
				$unset: rids.reduce(
					(acc, rid) => {
						acc[`roomRolePriorities.${rid}`] = '';
						return acc;
					},
					{} as Record<string, ''>,
				),
			},
		);
	}

	/**
	 * @param {string} uid
	 * @param {IRole['_id']} roles the list of role ids to remove
	 */
	removeRolesByUserId(uid: IUser['_id'], roles: IRole['_id'][]) {
		const query = {
			_id: uid,
		};

		const update = {
			$pullAll: {
				roles,
			},
		};

		return this.updateOne(query, update);
	}

	async isUserInRoleScope(uid: IUser['_id']) {
		const query = {
			_id: uid,
		};

		const options = {
			projection: { _id: 1 },
		};

		const found = await this.findOne(query, options);
		return !!found;
	}

	addBannerById(_id: IUser['_id'], banner: { id: string }) {
		const query = {
			_id,
			[`banners.${banner.id}.read`]: {
				$ne: true,
			},
		};

		const update = {
			$set: {
				[`banners.${banner.id}`]: banner,
			},
		};

		return this.updateOne(query, update);
	}

	countActiveUsersTOTPEnable(options?: FindOptions<IUser>) {
		const query = {
			'active': true,
			'services.totp.enabled': true,
		};
		return this.countDocuments(query, options);
	}

	countActiveUsersEmail2faEnable(options?: FindOptions<IUser>) {
		const query = {
			'active': true,
			'services.email2fa.enabled': true,
		};
		return this.countDocuments(query, options);
	}

	setAsFederated(uid: IUser['_id']) {
		const query = {
			_id: uid,
		};

		const update = {
			$set: {
				federated: true,
				federation: {
					version: 1,
				},
			},
		};
		return this.updateOne(query, update);
	}

	removeRoomByRoomId(rid: IRoom['_id'], options?: UpdateOptions) {
		return this.updateMany(
			{
				__rooms: rid,
			},
			{
				$pull: { __rooms: rid },
				$unset: { [`roomRolePriorities.${rid}`]: '' },
			},
			options,
		);
	}

	findOneByIdWithEmailAddress<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: IUser['_id'],
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		return this.findOne<T, O>(
			{
				_id: userId,
				emails: { $exists: true, $ne: [] },
			},
			options,
		);
	}

	countFederatedExternalUsers() {
		return this.countDocuments({
			federated: true,
		});
	}

	upsertXMPPUser(jid: string, origin: string, name?: string): Promise<IUser | null> {
		return this.findOneAndUpdate(
			{ username: jid, xmppFederation: { $exists: true } },
			{
				$set: {
					username: jid,
					...(name && { name }),
					type: 'user' as const,
					active: true,
					roles: ['federated-external'],
					requirePasswordChange: false,
					federated: true,
					xmppFederation: { version: 1 as const, jid, origin },
					_updatedAt: new Date(),
				},
				$setOnInsert: {
					...(!name && { name: jid }),
					status: UserStatus.OFFLINE,
					createdAt: new Date(),
				},
			},
			{
				upsert: true,
				returnDocument: 'after',
			},
		);
	}

	updateStatusAndStatusDefaultById(userId: IUser['_id'], status: UserStatus): Promise<UpdateResult> {
		return this.updateOne({ _id: userId }, { $set: { status, statusDefault: status } });
	}

	findOnlineUserFromList<T extends Document = ILivechatAgent>(
		userList: string | string[],
		isLivechatEnabledWhenAgentIdle?: boolean,
		acceptChatsWithNoAgents?: boolean,
	) {
		// TODO: Create class Agent
		const username = {
			$in: ([] as string[]).concat(userList),
		};

		const query = queryStatusAgentOnline({ username }, isLivechatEnabledWhenAgentIdle, acceptChatsWithNoAgents);

		return this.find<T>(query);
	}

	findOneOnlineAgentByUserList<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userList: string | string[],
		options?: O,
		isLivechatEnabledWhenAgentIdle?: boolean,
		acceptChatsWithNoAgents?: boolean,
	): Promise<DocumentWithProjection<T, O> | null> {
		// TODO:: Create class Agent
		const username = {
			$in: ([] as string[]).concat(userList),
		};

		const query = queryStatusAgentOnline({ username }, isLivechatEnabledWhenAgentIdle, acceptChatsWithNoAgents);

		return this.findOne<T, O>(query, options);
	}

	async getUnavailableAgents(
		_departmentId?: string,
		_extraQuery?: Filter<AvailableAgentsAggregation>,
		_isLivechatEnabledWhenAgentIdle?: boolean,
		_acceptChatsWithNoAgent?: boolean,
	): Promise<Pick<AvailableAgentsAggregation, 'username'>[]> {
		return [];
	}

	findBotAgents<T extends Document = ILivechatAgent>(usernameList?: string | string[]): FindCursor<T> {
		// TODO:: Create class Agent
		const query = {
			roles: {
				$all: ['bot', 'livechat-agent'],
			},
			...(usernameList && {
				username: {
					$in: ([] as string[]).concat(usernameList),
				},
			}),
		};

		return this.find<T>(query);
	}

	countBotAgents(usernameList?: string | string[]) {
		// TODO:: Create class Agent
		const query = {
			roles: {
				$all: ['bot', 'livechat-agent'],
			},
			...(usernameList && {
				username: {
					$in: ([] as string[]).concat(usernameList),
				},
			}),
		};

		return this.countDocuments(query);
	}

	removeAllRoomsByUserId(_id: IUser['_id']) {
		return this.updateOne(
			{
				_id,
			},
			{
				$set: { __rooms: [] },
				$unset: { roomRolePriorities: '' },
			},
		);
	}

	removeRoomByUserId(_id: IUser['_id'], rid: IRoom['_id']) {
		return this.updateOne(
			{
				_id,
				__rooms: rid,
			},
			{
				$pull: { __rooms: rid },
				$unset: { [`roomRolePriorities.${rid}`]: '' },
			},
		);
	}

	addRoomByUserId(_id: IUser['_id'], rid: IRoom['_id']) {
		return this.updateOne(
			{
				_id,
				__rooms: { $ne: rid },
			},
			{
				$addToSet: { __rooms: rid },
			},
		);
	}

	addRoomByUserIds(uids: IUser['_id'][], rid: IRoom['_id']) {
		return this.updateMany(
			{
				_id: { $in: uids },
				__rooms: { $ne: rid },
			},
			{
				$addToSet: { __rooms: rid },
			},
		);
	}

	removeRoomByRoomIds(rids: IRoom['_id'][]) {
		return this.updateMany(
			{
				__rooms: { $in: rids },
			},
			{
				$pullAll: { __rooms: rids },
				$unset: rids.reduce(
					(acc, rid) => {
						acc[`roomRolePriorities.${rid}`] = '';
						return acc;
					},
					{} as Record<string, ''>,
				),
			},
		);
	}

	addRoomRolePriorityByUserId(userId: IUser['_id'], rid: IRoom['_id'], priority: number) {
		return this.updateOne(
			{
				_id: userId,
			},
			{
				$set: {
					[`roomRolePriorities.${rid}`]: priority,
				},
			},
		);
	}

	async assignRoomRolePrioritiesByUserIdPriorityMap(userIdAndrolePriorityMap: Record<string, number>, rid: IRoom['_id']) {
		const operations = Object.entries(userIdAndrolePriorityMap).map(([userId, priority]) => ({
			updateOne: { filter: { _id: userId }, update: { $set: { [`roomRolePriorities.${rid}`]: priority } } },
		}));

		return operations.length ? (await this.bulkWrite(operations, { ordered: false })).modifiedCount : 0;
	}

	getLoginTokensByUserId(userId: IUser['_id']) {
		const query = {
			'services.resume.loginTokens.type': {
				$exists: true,
				$eq: 'personalAccessToken',
			},
			'_id': userId,
		};

		return this.find<ILoginToken>(query, { projection: { 'services.resume.loginTokens': 1 } });
	}

	addPersonalAccessTokenToUser({ userId, loginTokenObject }: { userId: IUser['_id']; loginTokenObject: ILoginToken }) {
		return this.updateOne(
			{ _id: userId },
			{
				$push: {
					'services.resume.loginTokens': loginTokenObject,
				},
			},
		);
	}

	removePersonalAccessTokenOfUser({
		userId,
		loginTokenObject,
	}: {
		userId: IUser['_id'];
		loginTokenObject: AtLeast<IPersonalAccessToken, 'type' | 'name'>;
	}) {
		return this.updateOne(
			{ _id: userId },
			{
				$pull: {
					'services.resume.loginTokens': loginTokenObject,
				},
			},
		);
	}

	findPersonalAccessTokenByTokenNameAndUserId({ userId, tokenName }: { userId: IUser['_id']; tokenName: string }) {
		const query = {
			'services.resume.loginTokens': {
				$elemMatch: { name: tokenName, type: 'personalAccessToken' },
			},
			'_id': userId,
		};

		return this.findOne(query);
	}

	findPersonalAccessTokenByHashedTokenAndUserId({ userId, hashedToken }: { userId: IUser['_id']; hashedToken: string }) {
		return this.findOne(
			{
				'_id': userId,
				'services.resume.loginTokens': { $elemMatch: { hashedToken, type: 'personalAccessToken' } },
			},
			{ projection: { _id: 1 } },
		);
	}

	async checkOnlineAgents(agentId: IUser['_id'], isLivechatEnabledWhenAgentIdle?: boolean, acceptChatsWithNoAgents?: boolean) {
		// TODO:: Create class Agent
		const query = queryStatusAgentOnline(agentId && { _id: agentId }, isLivechatEnabledWhenAgentIdle, acceptChatsWithNoAgents);

		return !!(await this.findOne(query));
	}

	findOnlineAgents<T extends Document = ILivechatAgent>(
		agentId?: IUser['_id'],
		isLivechatEnabledWhenAgentIdle?: boolean,
		acceptChatsWithNoAgents?: boolean,
	) {
		// TODO:: Create class Agent
		const query = queryStatusAgentOnline(agentId && { _id: agentId }, isLivechatEnabledWhenAgentIdle, acceptChatsWithNoAgents);

		return this.find<T>(query);
	}

	findOneOnlineAgentById<T extends Document = ILivechatAgent>(
		_id: IUser['_id'],
		isLivechatEnabledWhenAgentIdle?: boolean,
		acceptChatsWithNoAgents?: boolean,
		options?: FindOptions<IUser>,
	) {
		// TODO: Create class Agent
		const query = queryStatusAgentOnline({ _id }, isLivechatEnabledWhenAgentIdle, acceptChatsWithNoAgents);

		return this.findOne<T>(query, options);
	}

	countAgents() {
		// TODO: Create class Agent
		const query = {
			roles: 'livechat-agent',
		};

		return this.countDocuments(query);
	}

	// 2
	async getNextAgent(
		ignoreAgentId?: string,
		extraQuery?: Filter<AvailableAgentsAggregation>,
		enabledWhenAgentIdle?: boolean,
		acceptChatsWithNoAgents?: boolean,
	) {
		// TODO: Create class Agent
		// fetch all unavailable agents, and exclude them from the selection
		const unavailableAgents = (await this.getUnavailableAgents(undefined, extraQuery, enabledWhenAgentIdle, acceptChatsWithNoAgents)).map(
			(u) => u.username,
		);
		const extraFilters = {
			...(ignoreAgentId && { _id: { $ne: ignoreAgentId } }),
			// limit query to remove booked agents
			username: { $nin: unavailableAgents },
		};

		const query = queryAvailableAgentsForSelection(extraFilters, enabledWhenAgentIdle, acceptChatsWithNoAgents);

		const sort: Record<string, SortDirection> = {
			livechatCount: 1,
			username: 1,
		};

		const update = {
			$inc: {
				livechatCount: 1,
			},
		};

		const user = await this.findOneAndUpdate(query, update, { sort, returnDocument: 'after' });
		if (user) {
			return {
				agentId: user._id,
				username: user.username,
			};
		}
		return null;
	}

	async getNextBotAgent(ignoreAgentId?: string) {
		// TODO: Create class Agent
		const query = {
			roles: {
				$all: ['bot', 'livechat-agent'],
			},
			...(ignoreAgentId && { _id: { $ne: ignoreAgentId } }),
		};

		const sort = {
			livechatCount: 1,
			username: 1,
		};

		const update = {
			$inc: {
				livechatCount: 1,
			},
		};

		const user = await this.findOneAndUpdate(query, update, { sort, returnDocument: 'after' } as FindOneAndUpdateOptions);
		if (user) {
			return {
				agentId: user._id,
				username: user.username,
			};
		}
		return null;
	}

	setLivechatStatus(userId: IUser['_id'], status: ILivechatAgentStatus) {
		// TODO: Create class Agent
		const query = {
			_id: userId,
		};

		const update = {
			$set: {
				statusLivechat: status,
				livechatStatusSystemModified: false,
			},
		};

		return this.updateOne(query, update);
	}

	makeAgentUnavailable(userId: IUser['_id']) {
		const query = {
			_id: userId,
			roles: 'livechat-agent',
		};

		const update = {
			$set: {
				statusLivechat: ILivechatAgentStatus.NOT_AVAILABLE,
			},
		};

		return this.updateOne(query, update);
	}

	// TODO: improve type of livechatData
	setLivechatData(userId: IUser['_id'], data: Record<string, unknown> = {}) {
		// TODO: Create class Agent
		const query = {
			_id: userId,
		};

		const update = {
			$set: {
				livechat: data,
			},
		};

		return this.updateOne(query, update);
	}

	getAgentInfo(
		agentId: IUser['_id'],
		showAgentEmail = false,
	): Promise<Pick<ILivechatAgent, '_id' | 'name' | 'username' | 'phones' | 'customFields' | 'status' | 'livechat' | 'emails'> | null> {
		// TODO: Create class Agent
		const query = {
			_id: agentId,
		};

		const options = {
			projection: {
				name: 1,
				username: 1,
				phones: 1,
				customFields: 1,
				status: 1,
				livechat: 1,
				...(showAgentEmail && { emails: 1 }),
			},
		};

		return this.findOne(query, options);
	}

	setE2EPublicAndPrivateKeysByUserId(userId: IUser['_id'], { public_key, private_key }: { public_key: string; private_key: string }) {
		return this.updateOne(
			{ _id: userId },
			{
				$set: {
					'e2e.public_key': public_key,
					'e2e.private_key': private_key,
				},
			},
		);
	}

	async rocketMailUnsubscribe(_id: IUser['_id'], createdAt: string) {
		const query = {
			_id,
			createdAt: new Date(parseInt(createdAt)),
		};
		const update = {
			$set: {
				'mailer.unsubscribed': true,
			},
		};
		const affectedRows = (await this.updateOne(query, update)).modifiedCount;
		return affectedRows;
	}

	async fetchKeysByUserId(userId: IUser['_id']) {
		const user = await this.findOne({ _id: userId }, { projection: { e2e: 1 } });

		if (!user?.e2e?.public_key) {
			return {};
		}

		return {
			public_key: user.e2e.public_key,
			private_key: user.e2e.private_key,
		};
	}

	disable2FAAndSetTempSecretByUserId(userId: IUser['_id'], tempToken: string) {
		return this.updateOne(
			{
				_id: userId,
			},
			{
				$set: {
					'services.totp': {
						enabled: false,
						tempSecret: tempToken,
					},
				},
			},
		);
	}

	enable2FAAndSetSecretAndCodesByUserId(userId: IUser['_id'], secret: string, backupCodes: string[]) {
		return this.updateOne(
			{
				_id: userId,
			},
			{
				$set: {
					'services.totp.enabled': true,
					'services.totp.secret': secret,
					'services.totp.hashedBackup': backupCodes,
				},
				$unset: {
					'services.totp.tempSecret': 1,
				},
			},
		);
	}

	disable2FAByUserId(userId: IUser['_id']) {
		return this.updateOne(
			{
				_id: userId,
			},
			{
				$set: {
					'services.totp': {
						enabled: false,
					},
				},
			},
		);
	}

	update2FABackupCodesByUserId(userId: IUser['_id'], backupCodes: string[]) {
		return this.updateOne(
			{
				_id: userId,
			},
			{
				$set: {
					'services.totp.hashedBackup': backupCodes,
				},
			},
		);
	}

	enableEmail2FAByUserId(userId: IUser['_id']) {
		return this.updateOne(
			{
				_id: userId,
			},
			{
				$set: {
					'services.email2fa': {
						enabled: true,
						changedAt: new Date(),
					},
				},
			},
		);
	}

	disableEmail2FAByUserId(userId: IUser['_id']) {
		return this.updateOne(
			{
				_id: userId,
			},
			{
				$set: {
					'services.email2fa': {
						enabled: false,
						changedAt: new Date(),
					},
				},
			},
		);
	}

	findByIdsWithPublicE2EKey<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		ids: IUser['_id'][],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			'_id': {
				$in: ids,
			},
			'e2e.public_key': {
				$exists: 1,
			},
		};

		return this.find<T, O>(query, options);
	}

	resetE2EKey(userId: IUser['_id']) {
		return this.updateOne(
			{ _id: userId },
			{
				$unset: {
					e2e: '',
				},
			},
		);
	}

	removeExpiredEmailCodeOfUserId(userId: IUser['_id']) {
		return this.updateOne(
			{ '_id': userId, 'services.emailCode.expire': { $lt: new Date() } },
			{
				$unset: { 'services.emailCode': 1 },
			},
		);
	}

	removeEmailCodeOfUserId(userId: IUser['_id']) {
		return this.updateOne(
			{ _id: userId },
			{
				$unset: { 'services.emailCode': 1 },
			},
		);
	}

	incrementInvalidEmailCodeAttempt(userId: IUser['_id']) {
		return this.findOneAndUpdate(
			{ _id: userId },
			{
				$inc: { 'services.emailCode.attempts': 1 },
			},
			{
				returnDocument: 'after',
				projection: {
					'services.emailCode.attempts': 1,
				},
			},
		);
	}

	async maxInvalidEmailCodeAttemptsReached(userId: IUser['_id'], maxAttempts: number) {
		const result = await this.findOne(
			{
				'_id': userId,
				'services.emailCode.attempts': { $gte: maxAttempts },
			},
			{
				projection: {
					_id: 1,
				},
			},
		);
		return !!result?._id;
	}

	addEmailCodeByUserId(userId: IUser['_id'], code: string, expire: Date, notSentSince: Date) {
		return this.updateOne(
			{ '_id': userId, 'services.emailCode.sentAt': { $not: { $gt: notSentSince } } },
			{
				$set: {
					'services.emailCode': {
						code,
						expire,
						attempts: 0,
						sentAt: new Date(),
					},
				},
			},
		);
	}

	/**
	 * @param {IRole['_id'][]} roles the list of role ids
	 * @param {any} options
	 */
	findActiveUsersInRoles<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		roles: IRole['_id'][],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		roles = ([] as string[]).concat(roles);

		const query = {
			roles: { $in: roles },
			active: true,
		};

		return this.find<T, O>(query, options);
	}

	countActiveUsersInRoles(roles: IRole['_id'][], options?: FindOptions<IUser>) {
		roles = ([] as string[]).concat(roles);

		const query = {
			roles: { $in: roles },
			active: true,
		};

		return this.countDocuments(query, options);
	}

	findOneByUsernameAndServiceNameIgnoringCase<
		T extends Document = IUser,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(username: string | RegExp, userId: IUser['_id'], serviceName: string, options?: O): Promise<DocumentWithProjection<T, O> | null> {
		if (typeof username === 'string') {
			username = new RegExp(`^${escapeRegExp(username)}$`, 'i');
		}

		const query = { username, [`services.${serviceName}.id`]: userId };

		return this.findOne<T, O>(query, options);
	}

	findOneByEmailAddressAndServiceNameIgnoringCase<
		T extends Document = IUser,
		O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>,
	>(emailAddress: string, userId: IUser['_id'], serviceName: string, options?: O): Promise<DocumentWithProjection<T, O> | null> {
		const query = {
			'emails.address': String(emailAddress).trim(),
			[`services.${serviceName}.id`]: userId,
		};

		// safe to merge into `O`: only `O['projection']` feeds the return type, and it survives the spread.
		// note the model's `collation` wins over a caller-supplied one, so the lookup stays case insensitive.
		return this.findOne<T, O>(query, {
			...options,
			collation: { locale: 'en', strength: 2 }, // Case insensitive
		} as unknown as O);
	}

	findOneByEmailAddress<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		emailAddress: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = { 'emails.address': String(emailAddress).trim() };

		// safe to merge into `O`: only `O['projection']` feeds the return type, and it survives the spread.
		// note the model's `collation` wins over a caller-supplied one, so the lookup stays case insensitive.
		return this.findOne<T, O>(query, {
			...options,
			collation: { locale: 'en', strength: 2 }, // Case insensitive
		} as unknown as O);
	}

	findOneByEmailAddressExceptId<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		emailAddress: string,
		exceptUserId: IUser['_id'],
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = { 'emails.address': String(emailAddress).trim(), '_id': { $ne: exceptUserId } };

		// safe to merge into `O`: only `O['projection']` feeds the return type, and it survives the spread.
		// note the model's `collation` wins over a caller-supplied one, so the lookup stays case insensitive.
		return this.findOne<T, O>(query, {
			...options,
			collation: { locale: 'en', strength: 2 }, // Case insensitive
		} as unknown as O);
	}

	findOneByServiceId<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		serviceName: string,
		serviceId: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		return this.findOne<T, O>({ [`services.${serviceName}.id`]: serviceId }, options);
	}

	findOneWithoutLDAPByEmailAddress<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		emailAddress: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = {
			'emails.address': emailAddress.trim().toLowerCase(),
			'services.ldap': {
				$exists: false,
			},
		};

		return this.findOne<T, O>(query, options);
	}

	findOneAdmin<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: IUser['_id'],
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = { roles: { $in: ['admin'] }, _id: userId };

		return this.findOne<T, O>(query, options);
	}

	findOneByIdAndLoginToken<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		_id: IUser['_id'],
		token: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = {
			_id,
			'services.resume.loginTokens.hashedToken': token,
		};

		return this.findOne<T, O>(query, options);
	}

	findOneActiveById<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId?: IUser['_id'],
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = {
			_id: userId,
			active: true,
		};

		return this.findOne<T, O>(query, options);
	}

	findOneByIdOrUsername<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		idOrUsername: IUser['_id'] | IUser['username'],
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = {
			$or: [
				{
					_id: idOrUsername,
				},
				{
					username: idOrUsername,
				},
			],
		};

		return this.findOne<T, O>(query, options);
	}

	findOneByRoleAndType<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		role: IRole['_id'],
		type: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = { roles: role, type };

		return this.findOne<T, O>(query, options);
	}

	findWithStatusVisibilityConfig(userIds?: IUser['_id'][]) {
		return this.find<
			Pick<
				IUser,
				'_id' | 'username' | 'status' | 'statusText' | 'statusSource' | 'statusExpiresAt' | 'settings' | 'statusVisibilityDeniedByAdmin'
			>
		>(
			{
				...(userIds && { _id: { $in: userIds } }),
				$or: [
					{ 'settings.preferences.statusVisibilityDenied': { $exists: true, $ne: [] } },
					{ statusVisibilityDeniedByAdmin: { $exists: true, $ne: [] } },
				],
			},
			{
				projection: {
					'username': 1,
					'status': 1,
					'statusText': 1,
					'statusSource': 1,
					'statusExpiresAt': 1,
					'settings.preferences.statusVisibilityDenied': 1,
					'statusVisibilityDeniedByAdmin': 1,
				},
			},
		);
	}

	findPaginatedManagedPresenceUsers(searchTerm?: string, options?: FindOptions<IUser>): FindPaginated<FindCursor<IUser>> {
		const managed = {
			$or: [{ presenceDisabledByAdmin: true }, { statusVisibilityDeniedByAdmin: { $exists: true, $ne: [] } }],
		};

		const term = searchTerm?.trim();
		const filter: Filter<IUser> = term
			? {
					$and: [
						managed,
						{ $or: [{ username: { $regex: escapeRegExp(term), $options: 'i' } }, { name: { $regex: escapeRegExp(term), $options: 'i' } }] },
					],
				}
			: managed;

		return this.findPaginated(filter, options);
	}

	findPresenceDisabledByAdmin<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userIds?: IUser['_id'][],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>({ ...(userIds && { _id: { $in: userIds } }), presenceDisabledByAdmin: true }, options);
	}

	findPresenceUsersByIds<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		users: IUser['_id'][],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			_id: { $in: users },
			$or: [
				{ status: { $in: [UserStatus.ONLINE, UserStatus.AWAY, UserStatus.BUSY] } },
				{ statusText: { $exists: true, $ne: '' } },
				{ statusExpiresAt: { $exists: true } },
			],
		};
		return this.find<T, O>(query, options);
	}

	findUsersNotOffline<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			username: {
				$exists: true,
			},
			status: {
				$in: [UserStatus.ONLINE, UserStatus.AWAY, UserStatus.BUSY],
			},
		};

		return this.find<T, O>(query, options);
	}

	countUsersNotOffline(options?: FindOptions<IUser>) {
		const query = {
			username: {
				$exists: true,
			},
			status: {
				$in: [UserStatus.ONLINE, UserStatus.AWAY, UserStatus.BUSY],
			},
		};

		return this.countDocuments(query, options);
	}

	findNotIdUpdatedFrom<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		uid: IUser['_id'],
		from: Date,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query: Filter<IUser> = {
			_id: { $ne: uid },
			username: {
				$exists: true,
			},
			_updatedAt: { $gte: from },
		};

		return this.find<T, O>(query, options);
	}

	findOneByIdAndRole<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		userId: IUser['_id'],
		role: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = { _id: userId, roles: role };

		return this.findOne<T, O>(query, options);
	}

	findByUsernames<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		usernames: string[],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = { username: { $in: usernames } };

		return this.find<T, O>(query, options);
	}

	findByUsernamesIgnoringCase<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		usernames: string[],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = { username: { $in: usernames.filter(Boolean) } };

		return this.find<T, O>(query, { ...options, collation: { locale: 'en', strength: 2 } } as unknown as O);
	}

	findActiveByUserIds<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		ids: IUser['_id'][],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>(
			{
				active: true,
				type: { $nin: ['app'] },
				_id: { $in: ids },
			},
			options,
		);
	}

	countActiveLocalGuests(idExceptions: IUser['_id'] | IUser['_id'][] = []) {
		const query: Filter<IUser> = {
			active: true,
			type: { $nin: ['app'] },
			roles: {
				$eq: 'guest',
				$size: 1,
			},
			isRemote: { $ne: true },
		};

		if (idExceptions) {
			if (!Array.isArray(idExceptions)) {
				idExceptions = [idExceptions];
			}

			query._id = { $nin: idExceptions };
		}

		return this.countDocuments(query);
	}

	async getLastLogin(options: FindOptions<IUser> = { projection: { _id: 0, lastLogin: 1 } }) {
		options.sort = { lastLogin: -1 };
		const user = await this.findOne({}, options);
		return user?.lastLogin;
	}

	findUsersByUsernames<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		usernames: string[],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			username: {
				$in: usernames,
			},
		};

		return this.find<T, O>(query, options);
	}

	findUsersByIds<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		ids: IUser['_id'][],
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const query = {
			_id: {
				$in: ids,
			},
		};
		return this.find<T, O>(query, options);
	}

	/**
	 * @param {import('mongodb').Filter<import('@rocket.chat/core-typings').IStats>} projection
	 */
	getOldest<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		optionsParams?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = {
			_id: {
				$ne: 'rocket.cat',
			},
		};

		// safe to merge into `O`: only `O['projection']` feeds the return type, and it survives the spread.
		// note the model's `sort` wins over a caller-supplied one.
		const options = {
			...optionsParams,
			sort: {
				createdAt: 1,
			},
		} as unknown as O;

		return this.findOne<T, O>(query, options);
	}

	getSAMLByIdAndSAMLProvider(_id: IUser['_id'], provider: string) {
		return this.findOne(
			{
				_id,
				'services.saml.provider': provider,
			},
			{
				projection: { 'services.saml': 1 },
			},
		);
	}

	findBySAMLNameIdOrIdpSession<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		nameID: string,
		idpSession: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>(
			{
				$or: [{ 'services.saml.nameID': nameID }, { 'services.saml.idpSession': idpSession }],
			},
			options,
		);
	}

	findBySAMLInResponseTo<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		inResponseTo: string,
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		return this.find<T, O>(
			{
				'services.saml.inResponseTo': inResponseTo,
			},
			options,
		);
	}

	findOneBySipExtension<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		sipExtension: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		return this.findOne<T, O>(
			{
				sipExtension,
			},
			options,
		);
	}

	// UPDATE
	addImportIds(_id: IUser['_id'], importIds: string[]) {
		importIds = ([] as string[]).concat(importIds);

		const query = { _id };

		const update = {
			$addToSet: {
				importIds: {
					$each: importIds,
				},
			},
		};

		return this.updateOne(query, update);
	}

	updateInviteToken(_id: IUser['_id'], inviteToken: string) {
		const update = {
			$set: {
				inviteToken,
			},
		};

		return this.updateOne({ _id }, update);
	}

	updateLastLoginById(_id: IUser['_id']) {
		const update = {
			$set: {
				lastLogin: new Date(),
			},
		};

		return this.updateOne({ _id }, update);
	}

	addPasswordToHistory(_id: IUser['_id'], password: string, passwordHistoryAmount: number) {
		const update = {
			$push: {
				'services.passwordHistory': {
					$each: [password],
					$slice: -Number(passwordHistoryAmount),
				},
			},
		};
		return this.updateOne({ _id }, update);
	}

	setServiceId(_id: IUser['_id'], serviceName: string, serviceId: string) {
		const update: UpdateFilter<IUser> = { $set: {} };

		const serviceIdKey = `services.${serviceName}.id`;
		if (update.$set) {
			update.$set[serviceIdKey] = serviceId;
		}

		return this.updateOne({ _id }, update);
	}

	setServiceDataById(_id: IUser['_id'], serviceName: string, serviceData: Record<string, unknown>) {
		const fields = Object.fromEntries(Object.entries(serviceData).map(([key, value]) => [`services.${serviceName}.${key}`, value]));

		return this.updateOne({ _id }, { $set: fields });
	}

	createServiceIdIndex(serviceName: string) {
		return this.createIndex({ [`services.${serviceName}.id`]: 1 }, { unique: true, sparse: true });
	}

	dropServiceIdIndex(serviceName: string) {
		return this.dropIndex(`services.${serviceName}.id_1`);
	}

	setUsername(_id: IUser['_id'], username: string, options?: UpdateOptions) {
		const update = { $set: { username } };

		return this.updateOne({ _id }, update, { session: options?.session });
	}

	setEmail(_id: IUser['_id'], email: string, verified = false, options?: UpdateOptions) {
		const update = {
			$set: {
				emails: [
					{
						address: email,
						verified,
					},
				],
			},
		};

		return this.updateOne({ _id }, update, { session: options?.session });
	}

	// 5
	setEmailVerified(_id: IUser['_id'], email: string) {
		const query = {
			_id,
			emails: {
				$elemMatch: {
					address: email,
					verified: false,
				},
			},
		};

		const update = {
			$set: {
				'emails.$.verified': true,
			},
		};

		return this.updateOne(query, update);
	}

	setName(_id: IUser['_id'], name: string, options?: UpdateOptions) {
		const update = {
			$set: {
				name,
			},
		};

		return this.updateOne({ _id }, update, { session: options?.session });
	}

	unsetName(_id: IUser['_id'], options?: UpdateOptions) {
		const update = {
			$unset: {
				name: 1 as const,
			},
		};

		return this.updateOne({ _id }, update, { session: options?.session });
	}

	setCustomFields(_id: IUser['_id'], fields: Record<string, string>) {
		const values: Record<string, string> = {};
		Object.keys(fields).forEach((key) => {
			values[`customFields.${key}`] = fields[key];
		});

		const update = { $set: values };

		return this.updateOne({ _id }, update);
	}

	setAvatarData(_id: IUser['_id'], origin: string, etag: string, options?: UpdateOptions) {
		const update = {
			$set: {
				avatarOrigin: origin,
				avatarETag: etag,
			},
		};

		return this.updateOne({ _id }, update, { session: options?.session });
	}

	unsetAvatarData(_id: IUser['_id']) {
		const update: UpdateFilter<IUser> = {
			$unset: {
				avatarOrigin: 1,
				avatarETag: 1,
			},
		};

		return this.updateOne({ _id }, update);
	}

	setUserActive(_id: IUser['_id'], active: boolean | null) {
		if (active == null) {
			active = true;
		}
		if (active) {
			return this.updateOne({ _id }, { $set: { active }, $unset: { inactiveReason: 1 } });
		}

		return this.updateOne(
			{ _id },
			{
				$set: { 'active': false, 'inactiveReason': 'deactivated', 'services.resume.loginTokens': [] },
				$unset: { 'services.resume.matrixSuspended': 1 },
			},
		);
	}

	/**
	 * @param latestLastLoginDate
	 * @param {IRole['_id']} role the role id
	 * @param {boolean} active
	 */
	setActiveNotLoggedInAfterWithRole(latestLastLoginDate: Date, role: IRole['_id'] = 'user', active = false) {
		const neverActive = { lastLogin: { $exists: false }, createdAt: { $lte: latestLastLoginDate } };
		const idleTooLong = { lastLogin: { $lte: latestLastLoginDate } };

		const query = {
			$or: [neverActive, idleTooLong],
			active: true,
			roles: role,
		};

		const update: UpdateFilter<IUser> = {
			$set: {
				active,
				...(!active && { inactiveReason: 'idle_too_long' as const }),
				...(!active && { 'services.resume.loginTokens': [] }),
			},
			$unset: active ? { inactiveReason: 1 } : { 'services.resume.matrixSuspended': 1 },
		};

		return this.updateMany(query, update);
	}

	findActiveNotLoggedInAfterWithRole<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		latestLastLoginDate: Date,
		role: IRole['_id'] = 'user',
		options?: O,
	): FindCursor<DocumentWithProjection<T, O>> {
		const neverActive = { lastLogin: { $exists: false }, createdAt: { $lte: latestLastLoginDate } };
		const idleTooLong = { lastLogin: { $lte: latestLastLoginDate } };

		const query = {
			$or: [neverActive, idleTooLong],
			active: true,
			roles: role,
		};

		return this.find<T, O>(query, options);
	}

	unsetRequirePasswordChange(_id: IUser['_id']) {
		const update: UpdateFilter<IUser> = {
			$unset: {
				requirePasswordChange: true,
				requirePasswordChangeReason: true,
			},
		};

		return this.updateOne({ _id }, update);
	}

	setPasswordHash(_id: IUser['_id'], passwordHash: string) {
		return this.updateOne(
			{ _id },
			{
				$set: { 'services.password.bcrypt': passwordHash },
				$unset: { 'services.password.reset': 1, 'services.password.argon2': 1 },
			},
		);
	}

	setPasswordResetToken(_id: IUser['_id'], tokenRecord: PasswordTokenRecord) {
		return this.updateOne({ _id }, { $set: { 'services.password.reset': tokenRecord } });
	}

	setPasswordEnrollToken(_id: IUser['_id'], tokenRecord: PasswordTokenRecord) {
		return this.updateOne({ _id }, { $set: { 'services.password.enroll': tokenRecord } });
	}

	findOneByPasswordResetToken<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		token: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		return this.findOne<T, O>({ 'services.password.reset.token': token }, options);
	}

	findOneByPasswordEnrollToken<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		token: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		return this.findOne<T, O>({ 'services.password.enroll.token': token }, options);
	}

	completePasswordReset(_id: IUser['_id'], { token, email }: Pick<PasswordTokenRecord, 'token' | 'email'>, passwordHash: string) {
		return this.updateOneWithoutTimestamp(
			{ _id, 'emails.address': email, 'services.password.reset.token': token },
			{
				$set: { 'emails.$.verified': true, 'services.password.bcrypt': passwordHash },
				$unset: { 'services.password.reset': 1, 'services.email.verificationTokens': 1, 'services.password.argon2': 1 },
			},
		);
	}

	completePasswordEnroll(_id: IUser['_id'], { token, email }: Pick<PasswordTokenRecord, 'token' | 'email'>, passwordHash: string) {
		return this.updateOneWithoutTimestamp(
			{ _id, 'emails.address': email, 'services.password.enroll.token': token },
			{
				$set: { 'emails.$.verified': true, 'services.password.bcrypt': passwordHash },
				$unset: { 'services.password.enroll': 1, 'services.email.verificationTokens': 1, 'services.password.argon2': 1 },
			},
		);
	}

	changePasswordKeepingToken(_id: IUser['_id'], passwordHash: string, hashedToken: string | undefined) {
		return this.updateOneWithoutTimestamp(
			{ _id },
			{
				$set: { 'services.password.bcrypt': passwordHash },
				$pull: { 'services.resume.loginTokens': { hashedToken: { $ne: hashedToken } } },
				$unset: { 'services.password.reset': 1, 'services.email.verificationTokens': 1, 'services.password.argon2': 1 },
			},
		);
	}

	resetPasswordAndSetRequirePasswordChange(_id: IUser['_id'], requirePasswordChange: boolean, requirePasswordChangeReason: string) {
		const update = {
			$unset: {
				'services.password': 1 as const,
				'services.resume.matrixSuspended': 1 as const,
			},
			$pull: { 'services.resume.loginTokens': { matrixDevice: { $exists: true } } },
			$set: {
				requirePasswordChange,
				requirePasswordChangeReason,
			},
		};

		return this.updateOne({ _id }, update);
	}

	setLanguage(_id: IUser['_id'], language: string) {
		const update = {
			$set: {
				language,
			},
		};

		return this.updateOne({ _id }, update);
	}

	setProfile(_id: IUser['_id'], profile: Record<string, unknown>) {
		const update = {
			$set: {
				'settings.profile': profile,
			},
		};

		return this.updateOne({ _id }, update);
	}

	setBio(_id: IUser['_id'], bio = '') {
		const update: UpdateFilter<IUser> = {
			...(bio.trim()
				? {
						$set: {
							bio,
						},
					}
				: {
						$unset: {
							bio: 1,
						},
					}),
		};
		return this.updateOne({ _id }, update);
	}

	setNickname(_id: IUser['_id'], nickname = '') {
		const update: UpdateFilter<IUser> = {
			...(nickname.trim()
				? {
						$set: {
							nickname,
						},
					}
				: {
						$unset: {
							nickname: 1,
						},
					}),
		};
		return this.updateOne({ _id }, update);
	}

	setPhones(_id: IUser['_id'], phones: IUser['phones']) {
		const update: UpdateFilter<IUser> = phones?.length ? { $set: { phones } } : { $unset: { phones: 1 } };
		return this.updateOne({ _id }, update);
	}

	clearSettings(_id: IUser['_id']) {
		const update = {
			$set: {
				settings: {},
			},
		};

		return this.updateOne({ _id }, update);
	}

	setPreferences(_id: IUser['_id'], preferences: Record<string, string>) {
		const settingsObject = Object.assign(
			{},
			...Object.keys(preferences).map((key) => ({
				...(preferences[key] !== undefined && { [`settings.preferences.${key}`]: preferences[key] }),
			})),
		);

		const update: DeepWritable<UpdateFilter<IUser>> = {
			$set: settingsObject,
		};
		if (parseInt(preferences.clockMode) === 0) {
			delete update.$set?.['settings.preferences.clockMode'];
			update.$unset = { 'settings.preferences.clockMode': 1 };
		}

		return this.updateOne({ _id }, update);
	}

	setTwoFactorAuthorizationHashAndUntilForUserIdAndToken(_id: IUser['_id'], token: string, hash: string, until: Date) {
		return this.updateOne(
			{
				_id,
				'services.resume.loginTokens.hashedToken': token,
			},
			{
				$set: {
					'services.resume.loginTokens.$.twoFactorAuthorizedHash': hash,
					'services.resume.loginTokens.$.twoFactorAuthorizedUntil': until,
				},
			},
		);
	}

	setUtcOffset(_id: IUser['_id'], utcOffset: number) {
		const query = {
			_id,
			utcOffset: {
				$ne: utcOffset,
			},
		};

		const update = {
			$set: {
				utcOffset,
			},
		};

		return this.updateOne(query, update);
	}

	setReason(_id: IUser['_id'], reason: string) {
		const update = {
			$set: {
				reason,
			},
		};

		return this.updateOne({ _id }, update);
	}

	unsetReason(_id: IUser['_id']) {
		const update = {
			$unset: {
				reason: true as const,
			},
		};

		return this.updateOne({ _id }, update);
	}

	async bannerExistsById(_id: IUser['_id'], bannerId: string) {
		const query = {
			_id,
			[`banners.${bannerId}`]: {
				$exists: true,
			},
		};

		return (await this.countDocuments(query)) !== 0;
	}

	setBannerReadById(_id: IUser['_id'], bannerId: string) {
		const query = {
			_id,
			[`banners.${bannerId}`]: {
				$exists: true,
			},
		};
		const update = {
			$set: {
				[`banners.${bannerId}.read`]: true,
			},
		};

		return this.updateOne(query, update);
	}

	removeBannerById(_id: IUser['_id'], bannerId: string) {
		const update = {
			$unset: {
				[`banners.${bannerId}`]: true as const,
			},
		};

		return this.updateOne({ _id }, update);
	}

	async setBannersInBulk(updates: { userId: IUser['_id']; banners: NonNullable<IUser['banners']> }[]) {
		const ops: AnyBulkWriteOperation<IUser>[] = updates.map(({ userId, banners }) => ({
			updateOne: {
				filter: { _id: userId },
				update: { $set: { banners } },
			},
		}));

		return this.bulkWrite(ops);
	}

	removeSamlServiceSession(_id: IUser['_id']) {
		const update = {
			$unset: {
				'services.saml.idpSession': 1 as const,
			},
		};

		return this.updateOne({ _id }, update);
	}

	setSamlInResponseTo(_id: IUser['_id'], inResponseTo: string) {
		return this.updateOne(
			{
				_id,
			},
			{
				$set: {
					'services.saml.inResponseTo': inResponseTo,
				},
			},
		);
	}

	// INSERT
	create(data: InsertionModel<IUser>) {
		const user = {
			createdAt: new Date(),
			avatarOrigin: 'none',
		} as InsertionModel<IUser>;

		Object.assign(user, data);

		return this.insertOne(user);
	}

	createIfNotExists({ _id, ...data }: Partial<IUser> & Pick<IUser, '_id'>): Promise<UpdateResult> {
		return this.updateOne(
			{ _id },
			{
				$setOnInsert: {
					createdAt: new Date(),
					avatarOrigin: 'none',
					...data,
				},
			},
			{ upsert: true },
		);
	}

	// REMOVE
	override removeById(_id: IUser['_id']) {
		return this.deleteOne({ _id });
	}

	countActiveUsersByService(serviceName: string, options?: FindOptions<IUser>) {
		const query = {
			active: true,
			type: { $nin: ['app'] },
			roles: { $ne: ['guest'] },
			[`services.${serviceName}`]: { $exists: true },
		};

		return this.countDocuments(query, options);
	}

	// here
	async getActiveLocalUserCount() {
		return Promise.all([
			// Count all active users (fast based on index)
			this.countDocuments({
				active: true,
			}),
			// Count all active that are guests, apps, bots or federated
			// Fast based on indexes, usually based on guest index as is usually small
			this.countDocuments({
				active: true,
				$or: [{ roles: ['guest'] }, { type: { $in: ['app', 'bot'] } }, { federated: true }, { isRemote: true }],
			}),
			// Get all active and remove the guests, apps, bots and federated
		]).then((results) => results.reduce((a, b) => a - b));
	}

	getActiveLocalGuestCount(idExceptions = []) {
		return this.countActiveLocalGuests(idExceptions);
	}

	removeOlderResumeTokensByUserId(userId: IUser['_id'], fromDate: Date) {
		return this.updateOne(
			{ _id: userId },
			{
				$pull: {
					'services.resume.loginTokens': expiredLogin(fromDate),
				},
			},
		);
	}

	findAllUsersWithPendingAvatar() {
		const query = {
			_pendingAvatarUrl: {
				$exists: true,
			},
		};

		const options = {
			projection: {
				_id: 1,
				name: 1,
				_pendingAvatarUrl: 1,
			},
		};

		return this.find(query, options);
	}

	countAllUsersWithPendingAvatar() {
		const query = {
			_pendingAvatarUrl: {
				$exists: true,
			},
		};

		return this.countDocuments(query);
	}

	updateCustomFieldsById(userId: IUser['_id'], customFields: Record<string, unknown>) {
		return this.updateOne(
			{ _id: userId },
			{
				$set: {
					customFields,
				},
			},
		);
	}

	countRoomMembers(roomId: IRoom['_id']) {
		return this.countDocuments({ __rooms: roomId, active: true });
	}

	removeAgent(_id: IUser['_id']) {
		const update: UpdateFilter<IUser> = {
			$unset: {
				livechat: 1,
				statusLivechat: 1,
				openBusinessHours: 1,
			},
		};

		return this.updateOne({ _id }, update);
	}

	countByRole(role: IRole['_id']) {
		return this.countDocuments({ roles: role });
	}

	updateLivechatStatusByAgentIds(userIds: IUser['_id'][], status: ILivechatAgentStatus) {
		return this.updateMany(
			{
				_id: { $in: userIds },
			},
			{
				$set: {
					statusLivechat: status,
				},
			},
		);
	}

	countActiveUsersInNonDMRoom(rid: string) {
		return this.countDocuments({ active: true, __rooms: rid });
	}

	countActiveUsersByIds(ids: IUser['_id'][]) {
		return this.countDocuments({ _id: { $in: ids }, active: true });
	}

	addEmailVerificationToken(_id: IUser['_id'], tokenRecord: EmailVerificationTokenRecord) {
		return this.updateOne({ _id }, { $push: { 'services.email.verificationTokens': tokenRecord } });
	}

	verifyEmailByAddress(_id: IUser['_id'], emailAddress: string) {
		return this.updateOne(
			{ _id, 'emails.address': emailAddress },
			{
				$set: { 'emails.$.verified': true },
				$pull: { 'services.email.verificationTokens': { address: emailAddress } },
			},
		);
	}

	verifyEmailByToken(_id: IUser['_id'], { token, address }: Pick<EmailVerificationTokenRecord, 'token' | 'address'>, emailIndex: number) {
		return this.updateOneWithoutTimestamp(
			{
				_id,
				[`emails.${emailIndex}.address`]: address,
				'services.email.verificationTokens': { $elemMatch: { token, address } },
			},
			{
				$set: { [`emails.${emailIndex}.verified`]: true },
				$pull: { 'services.email.verificationTokens': { address } },
			},
		);
	}

	findOneByEmailVerificationToken<T extends Document = IUser, O extends FindOptionsWithProjection<T> = FindOptionsWithProjection<T>>(
		token: string,
		options?: O,
	): Promise<DocumentWithProjection<T, O> | null> {
		const query = {
			'services.email.verificationTokens.token': token,
		};

		return this.findOne<T, O>(query, options);
	}
}

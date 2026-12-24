import type { IModerationAudit, IModerationReport, IUser, IUserEmail, UserReport } from '@rocket.chat/core-typings';
import { ModerationReports, Users } from '@rocket.chat/models';
import {
	ajv,
	isArchiveReportProps,
	isGetUserReportsParams,
	isModerationDeleteMsgHistoryParams,
	isModerationReportUserPost,
	isReportHistoryProps,
	isReportInfoParams,
	isReportsByMsgIdParams,
	paginatedResponseProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { escapeRegExp } from '@rocket.chat/tools';

import { deleteReportedMessages } from '../../lib/moderation/deleteReportedMessages';
import { API } from '../api';
import { getPaginationItems } from '../lib/getPaginationItems';

type ReportMessage = Pick<IModerationReport, '_id' | 'message' | 'ts' | 'room'>;

// TODO: IModerationAudit defines `ts` as `Date | string` which generates a oneOf in JSON Schema.
// When the aggregation returns `ts` as an ISO date string, it matches both `Date` (format: "date-time")
// and `string` schemas simultaneously, causing AJV oneOf validation to fail with "passingSchemas: 0,1".
// Until the core-typings type is revised (either narrowing `ts` to `string` to match what MongoDB
// aggregation actually returns, or adjusting the AJV schema generation for union types), we use a
// relaxed inline schema here that accepts `ts` as a string.
const paginatedReportsResponseSchema = ajv.compile<{ reports: IModerationAudit[]; count: number; offset: number; total: number }>({
	type: 'object',
	properties: {
		reports: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					userId: { type: 'string' },
					username: { type: 'string' },
					name: { type: 'string' },
					message: { type: 'string' },
					msgId: { type: 'string' },
					ts: { type: 'string' },
					rooms: { type: 'array', items: { type: 'object' } },
					roomIds: { type: 'array', items: { type: 'string' } },
					count: { type: 'number' },
					isUserDeleted: { type: 'boolean' },
				},
				required: ['userId', 'ts', 'rooms', 'roomIds', 'count', 'isUserDeleted'],
				additionalProperties: false,
			},
		},
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['reports', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

// TODO: IModerationAudit defines `ts` as `Date | string` which generates a oneOf in JSON Schema.
// When the aggregation returns `ts` as an ISO date string, it matches both `Date` (format: "date-time")
// and `string` schemas simultaneously, causing AJV oneOf validation to fail with "passingSchemas: 0,1".
// Until the core-typings type is revised (either narrowing `ts` to `string` to match what MongoDB
// aggregation actually returns, or adjusting the AJV schema generation for union types), we use a
// relaxed inline schema here that accepts `ts` as a string.
const paginatedUserReportsResponseSchema = ajv.compile<{
	reports: (Pick<UserReport, '_id' | 'reportedUser' | 'ts'> & { count: number })[];
	count: number;
	offset: number;
	total: number;
}>({
	type: 'object',
	properties: {
		reports: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					reportedUser: { type: 'object' },
					ts: { type: 'string' },
					count: { type: 'number' },
				},
				required: ['reportedUser', 'ts', 'count'],
				additionalProperties: false,
			},
		},
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['reports', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

const reportedMessagesResponseSchema = ajv.compile<{
	user: Pick<IUser, 'username' | 'name' | '_id'> | null;
	messages: Pick<IModerationReport, '_id' | 'message' | 'ts' | 'room'>[];
	count: number;
	total: number;
	offset: number;
}>({
	type: 'object',
	properties: {
		user: {
			oneOf: [
				{
					type: 'object',
					properties: {
						_id: { type: 'string' },
						username: { type: 'string' },
						name: { type: 'string' },
					},
					required: ['_id', 'username'],
					additionalProperties: false,
				},
				{ type: 'null' },
			],
		},
		messages: { type: 'array', items: { type: 'object' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['user', 'messages', 'count', 'total', 'offset', 'success'],
	additionalProperties: false,
});

// TODO: IModerationAudit defines `ts` as `Date | string` which generates a oneOf in JSON Schema.
// When the aggregation returns `ts` as an ISO date string, it matches both `Date` (format: "date-time")
// and `string` schemas simultaneously, causing AJV oneOf validation to fail with "passingSchemas: 0,1".
// Until the core-typings type is revised (either narrowing `ts` to `string` to match what MongoDB
// aggregation actually returns, or adjusting the AJV schema generation for union types), we use a
// relaxed inline schema here that accepts `ts` as a string.
const reportsByUserIdResponseSchema = ajv.compile<{
	user: Pick<IUser, '_id' | 'username' | 'name' | 'avatarETag' | 'active' | 'roles' | 'emails' | 'createdAt'> | null;
	reports: IModerationReport[];
	count: number;
	total: number;
	offset: number;
}>({
	type: 'object',
	properties: {
		user: {
			oneOf: [
				{
					type: 'object',
					properties: {
						_id: { type: 'string' },
						username: { type: 'string' },
						name: { type: 'string' },
						avatarETag: { type: 'string' },
						active: { type: 'boolean' },
						roles: { type: 'array', items: { type: 'string' } },
						emails: { type: 'array', items: { type: 'object' } },
						createdAt: { type: 'string' },
					},
					required: ['_id', 'username'],
					additionalProperties: false,
				},
				{ type: 'null' },
			],
		},
		reports: { type: 'array', items: { type: 'object' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['user', 'reports', 'count', 'total', 'offset', 'success'],
	additionalProperties: false,
});

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

// TODO: IModerationAudit defines `ts` as `Date | string` which generates a oneOf in JSON Schema.
// When the aggregation returns `ts` as an ISO date string, it matches both `Date` (format: "date-time")
// and `string` schemas simultaneously, causing AJV oneOf validation to fail with "passingSchemas: 0,1".
// Until the core-typings type is revised (either narrowing `ts` to `string` to match what MongoDB
// aggregation actually returns, or adjusting the AJV schema generation for union types), we use a
// relaxed inline schema here that accepts `ts` as a string.
const reportInfoResponseSchema = ajv.compile<{ report: IModerationReport | null }>({
	type: 'object',
	properties: {
		report: { type: ['object', 'null'] },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['report', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'moderation.reportsByUsers',
	{
		summary: 'Get Reported Messages',
		tags: ['Moderation'],
		description: `Retrieves all the reported messages grouped by users.
Permission required: \`view-moderation-console\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.2.0            | Added       |`,
		examples: {
			query: {
				oldest: '2021-09-30T09:33:15.621Z',
				latest: '2023-08-30T09:33:15.621Z',
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					'Success Example': {
						value: {
							reports: [
								{
									rooms: [
										{
											_id: '6423ce62c29657e5b3ba2675rbAXPnMktTFbNpwtJ',
											t: 'd',
											federated: true,
										},
									],
									count: 1,
									message: 'hi',
									msgId: 'tDNLALSFk2LET2JZH',
									ts: '2023-08-30T09:38:38.792Z',
									username: 'test.test',
									name: 'test test',
									userId: 'rbAXPnMktTFbNpwtJ',
									isUserDeleted: false,
								},
								{
									rooms: [
										{
											_id: '5fRTXMt7DMJbpPJfhrbAXPnMktTFbNpwtJ',
											t: 'd',
										},
									],
									count: 2,
									message: 'himm',
									msgId: 'xY8cN7yuPQfBgJ9xz',
									ts: '2023-08-30T09:33:15.621Z',
									username: 'test.test',
									name: 'Testtest',
									userId: '5fRTXMt7DMJbpPJfh',
									isUserDeleted: false,
								},
							],
							count: 2,
							offset: 0,
							total: 3,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			selector:
				"Case-insensitive text matched against the reported message, the report description and the message author's username or name.",
			oldest: 'It represents the oldest point in time for which you want to retrieve moderation reports.',
			latest: 'It represents the oldest point in time for which you want to retrieve moderation reports.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'How many items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		permissionsRequired: ['view-moderation-console'],
		query: isReportHistoryProps,
		response: {
			200: paginatedReportsResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { latest: _latest, oldest: _oldest, selector = '' } = this.queryParams;

		const { count = 20, offset = 0 } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();

		const latest = _latest ? new Date(_latest) : new Date();
		const oldest = _oldest ? new Date(_oldest) : new Date(0);

		const escapedSelector = escapeRegExp(selector);

		const reports = await ModerationReports.findMessageReportsGroupedByUser(latest, oldest, escapedSelector, {
			offset,
			count,
			sort,
		}).toArray();

		if (reports.length === 0) {
			return API.v1.success({
				reports,
				count: 0,
				offset,
				total: 0,
			});
		}

		const total = await ModerationReports.getTotalUniqueReportedUsers(latest, oldest, escapedSelector, true);

		return API.v1.success({
			reports,
			count: reports.length,
			offset,
			total,
		});
	},
);

API.v1.get(
	'moderation.userReports',
	{
		summary: 'Get Reported Users',
		tags: ['Moderation'],
		parameterDescriptions: {
			latest: 'Only includes reports created before this ISO 8601 date and time; defaults to now.',
			oldest: 'Only includes reports created after this ISO 8601 date and time; defaults to the epoch.',
			selector: "Case-insensitive text matched against the reported user's username or name.",
			sort: 'JSON object of fields to order by, with 1 for ascending and -1 for descending, for example `{"ts": -1}`.',
		},
		description: 'Get the list of reported users. Permission required: `view-moderation-console`',
		examples: {
			response: {
				200: {
					'Example 1': {
						value: {
							reports: [
								{
									count: 1,
									reportedUser: {
										_id: 'J6Q87AnWP5aNc9xhx',
										createdAt: '2025-02-04T13:02:39.356Z',
										username: 'cat.kate',
										emails: [
											{
												address: 'testaz@example.com',
												verified: false,
											},
										],
										name: 'cat kate',
									},
									ts: '2026-01-16T07:36:00.020Z',
								},
							],
							count: 1,
							offset: 0,
							total: 1,
							success: true,
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['view-moderation-console'],
		query: isReportHistoryProps,
		response: {
			200: paginatedUserReportsResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { latest: _latest, oldest: _oldest, selector = '' } = this.queryParams;

		const { count = 20, offset = 0 } = await getPaginationItems(this.queryParams);

		const { sort } = await this.parseJsonQuery();

		const latest = _latest ? new Date(_latest) : new Date();

		const oldest = _oldest ? new Date(_oldest) : new Date(0);

		const escapedSelector = escapeRegExp(selector);

		const reports = await ModerationReports.findUserReports(latest, oldest, escapedSelector, {
			offset,
			count,
			sort,
		}).toArray();

		if (reports.length === 0) {
			return API.v1.success({
				reports,
				count: 0,
				offset,
				total: 0,
			});
		}

		const total = await ModerationReports.getTotalUniqueReportedUsers(latest, oldest, escapedSelector);

		return API.v1.success({
			reports,
			count: reports.length,
			offset,
			total,
		});
	},
);

API.v1.get(
	'moderation.user.reportedMessages',
	{
		summary: "Get User's Reported Messages",
		tags: ['Moderation'],
		description: `Retrieve all reported messages of a user.
Permission required: \`view-moderation-console\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.2.0            | Added       |`,
		examples: {
			query: {
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					'Success Example': {
						value: {
							user: {
								_id: '5fRTXMt7DMJbpPJfh',
								username: 'test.test',
								name: 'Testtest',
							},
							messages: [
								{
									_id: '64ef0f992c26843a68c1f785',
									message: {
										_id: 'EbhcT4vjrCDyZuHKq',
										rid: '5fRTXMt7DMJbpPJfhrbAXPnMktTFbNpwtJ',
										msg: 'hola',
										ts: '2023-08-30T09:44:30.805Z',
										u: {
											_id: '5fRTXMt7DMJbpPJfh',
											username: 'test.test',
											name: 'Testtest',
										},
										_updatedAt: '2023-08-30T09:44:30.968Z',
										urls: [],
										mentions: [],
										channels: [],
										md: [
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'PLAIN_TEXT',
														value: 'hola',
													},
												],
											},
										],
									},
									room: {
										_id: '5fRTXMt7DMJbpPJfhrbAXPnMktTFbNpwtJ',
										t: 'd',
									},
									ts: '2023-08-30T09:44:57.912Z',
								},
								{
									_id: '64ef0cdb2c26843a68c1f780',
									message: {
										_id: 'xY8cN7yuPQfBgJ9xz',
										rid: '5fRTXMt7DMJbpPJfhrbAXPnMktTFbNpwtJ',
										msg: 'himm',
										ts: '2023-07-11T01:37:07.951Z',
										u: {
											_id: '5fRTXMt7DMJbpPJfh',
											username: 'test.test',
											name: 'Testtest',
										},
										_updatedAt: '2023-07-11T01:37:08.024Z',
										urls: [],
										mentions: [],
										channels: [],
										md: [
											{
												type: 'PARAGRAPH',
												value: [
													{
														type: 'PLAIN_TEXT',
														value: 'himm',
													},
												],
											},
										],
									},
									room: {
										_id: '5fRTXMt7DMJbpPJfhrbAXPnMktTFbNpwtJ',
										t: 'd',
									},
									ts: '2023-08-30T09:33:15.621Z',
								},
							],
							count: 2,
							total: 2,
							offset: 0,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			selector: 'Case-insensitive text matched against the text of the reported messages.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'How many items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			userId: 'The id of the user whose reported messages should be retrieved.',
		},
		authRequired: true,
		permissionsRequired: ['view-moderation-console'],
		query: isGetUserReportsParams,
		response: {
			200: reportedMessagesResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { userId, selector = '' } = this.queryParams;

		const { sort } = await this.parseJsonQuery();

		const { count = 50, offset = 0 } = await getPaginationItems(this.queryParams);

		const user = await Users.findOneById<Pick<IUser, '_id' | 'username' | 'name'>>(userId, {
			projection: { _id: 1, username: 1, name: 1 },
		});

		const escapedSelector = escapeRegExp(selector);

		const { cursor, totalCount } = ModerationReports.findReportedMessagesByReportedUserId(userId, escapedSelector, {
			offset,
			count,
			sort,
		});

		const [reports, total] = await Promise.all([cursor.toArray(), totalCount]);

		const uniqueMessages: ReportMessage[] = [];
		const visited = new Set<string>();
		for (const report of reports) {
			if (visited.has(report.message._id)) {
				continue;
			}
			visited.add(report.message._id);
			uniqueMessages.push(report);
		}

		return API.v1.success({
			user,
			messages: uniqueMessages,
			count: reports.length,
			total,
			offset,
		});
	},
);

API.v1.get(
	'moderation.user.reportsByUserId',
	{
		summary: 'Get User Reports by User ID',
		tags: ['Moderation'],
		description: "Get the details of a specific user's reports. Permission required: `view-moderation-console`",
		examples: {
			query: {
				userId: 'Ahgf5k9Ca4YEdMjwX',
			},
			response: {
				200: {
					'Example 1': {
						value: {
							user: {
								_id: 'J6Q87AnWP5aNc9xhx',
								createdAt: '2025-02-04T13:02:39.356Z',
								username: 'cat.kate',
								emails: [
									{
										address: 'testaz@example.com',
										verified: false,
									},
								],
								roles: ['user', 'livechat-agent', 'livechat-monitor'],
								active: true,
								name: 'cat kate',
								avatarETag: 'pwJbBtoz47Zkf9myK',
							},
							reports: [
								{
									_id: '6969ea608de1f4fa0e7f62fa',
									description: 'issue',
									reportedBy: {
										_id: 'C38WSSzrGd2NCjzqJ',
										name: 'test cat',
										username: 'test.cat',
										createdAt: null,
									},
									reportedUser: {
										_id: 'J6Q87AnWP5aNc9xhx',
										createdAt: '2025-02-04T13:02:39.356Z',
										username: 'cat.kate',
										emails: [
											{
												address: 'testaz@example.com',
												verified: false,
											},
										],
										name: 'cat kate',
									},
									ts: '2026-01-16T07:36:00.020Z',
								},
							],
							count: 1,
							total: 1,
							offset: 0,
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'userId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			selector: "Case-insensitive text matched against the reported user's username or name.",
			sort: 'JSON object of fields to order by, with 1 for ascending and -1 for descending, for example `{"ts": -1}`.',
			userId:
				'Enter the user ID for which you want to retrieve the reports. Make sure that the user ID belongs to the user whose reports you want to retrieve. Entering a user ID with no reports returns the user details, and an incorrect ID returns null results.',
		},
		authRequired: true,
		permissionsRequired: ['view-moderation-console'],
		query: isGetUserReportsParams,
		response: {
			200: reportsByUserIdResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { userId, selector = '' } = this.queryParams;
		const { sort } = await this.parseJsonQuery();
		const { count = 50, offset = 0 } = await getPaginationItems(this.queryParams);

		const user = await Users.findOneById<IUser>(userId, {
			projection: {
				_id: 1,
				username: 1,
				name: 1,
				avatarETag: 1,
				active: 1,
				roles: 1,
				emails: 1,
				createdAt: 1,
			},
		});

		const escapedSelector = escapeRegExp(selector);
		const { cursor, totalCount } = ModerationReports.findUserReportsByReportedUserId(userId, escapedSelector, {
			offset,
			count,
			sort,
		});

		const [reports, total] = await Promise.all([cursor.toArray(), totalCount]);

		const emailSet = new Map<IUserEmail['address'], IUserEmail>();

		reports.forEach((report) => {
			const email = report.reportedUser?.emails?.[0];
			if (email) {
				emailSet.set(email.address, email);
			}
		});
		if (user) {
			user.emails = Array.from(emailSet.values());
		}

		return API.v1.success({
			user,
			reports,
			count: reports.length,
			total,
			offset,
		});
	},
);

API.v1.post(
	'moderation.user.deleteReportedMessages',
	{
		summary: 'Delete Reported Messages of a User',
		tags: ['Moderation'],
		description: `Delete all the reports of messages that belongs to user. Permission required: \`manage-moderation-actions\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.2.0            | Added       |`,
		authRequired: true,
		permissionsRequired: ['manage-moderation-actions'],
		body: isModerationDeleteMsgHistoryParams,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { userId, reason } = this.bodyParams;

		const sanitizedReason = reason?.trim() ? reason : 'No reason provided';

		const { user: moderator } = this;

		const batchSize = 100;
		const deletedMessageIds = new Set<string>();
		let hasReportedMessages = false;

		while (true) {
			const reports = await ModerationReports.findNotHiddenMessageReportsByUserId(userId, batchSize).toArray();
			if (reports.length === 0) {
				break;
			}

			hasReportedMessages = true;

			const uniqueMessages = Array.from(new Map(reports.map((report) => [report.message._id, report.message])).values());
			const messageIds = uniqueMessages.map((message) => message._id);
			const messagesToDelete = uniqueMessages.filter((message) => !deletedMessageIds.has(message._id));

			if (messagesToDelete.length > 0) {
				await deleteReportedMessages(messagesToDelete, moderator);
				for (const message of messagesToDelete) {
					deletedMessageIds.add(message._id);
				}
			}

			await ModerationReports.hideMessageReportsByMessageIds(messageIds, this.userId, sanitizedReason, 'DELETE Messages');

			if (reports.length < batchSize) {
				break;
			}
		}

		if (!hasReportedMessages) {
			return API.v1.failure('No reported messages found for this user.');
		}

		return API.v1.success();
	},
);

API.v1.post(
	'moderation.dismissReports',
	{
		summary: 'Dismiss Reports',
		tags: ['Moderation'],
		description: `You can dismiss all the reports of a particular user by the \`userId\`. You can also dismiss the report of a message by the \`msgId\`.
Permission required: \`manage-moderation-actions\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.2.0            | Added       |`,
		authRequired: true,
		permissionsRequired: ['manage-moderation-actions'],
		body: isArchiveReportProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { userId, msgId, reason, action: actionParam } = this.bodyParams;

		if (userId) {
			const report = await ModerationReports.findOne({ 'message.u._id': userId, '_hidden': { $ne: true } }, { projection: { _id: 1 } });
			if (!report) {
				return API.v1.failure('no-reports-found');
			}
		}

		if (msgId) {
			const report = await ModerationReports.findOne({ 'message._id': msgId, '_hidden': { $ne: true } }, { projection: { _id: 1 } });
			if (!report) {
				return API.v1.failure('no-reports-found');
			}
		}

		const sanitizedReason: string = reason?.trim() ? reason : 'No reason provided';
		const action: string = actionParam ?? 'None';

		const { userId: moderatorId } = this;

		if (userId) {
			await ModerationReports.hideMessageReportsByUserId(userId, moderatorId, sanitizedReason, action);
		} else {
			await ModerationReports.hideMessageReportsByMessageId(msgId as string, moderatorId, sanitizedReason, action);
		}

		return API.v1.success();
	},
);

API.v1.post(
	'moderation.dismissUserReports',
	{
		summary: 'Dismiss User Reports',
		tags: ['Moderation'],
		description: 'Dismiss a specific reported user from the list of reported users. Permission required: `manage-moderation-actions`',
		examples: {
			body: {
				'Example 1': {
					value: {
						userId: 'qHWhoJwwgk4bwcoNq',
						reason: 'Description',
					},
				},
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: `must have required property 'msgId'
 must have required property 'userId'
 must match exactly one schema in oneOf [error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['manage-moderation-actions'],
		body: isArchiveReportProps,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { userId, reason, action: actionParam } = this.bodyParams;

		if (!userId) {
			return API.v1.failure('error-user-id-param-not-provided');
		}

		const sanitizedReason: string = reason ?? 'No reason provided';
		const action: string = actionParam ?? 'None';

		const { userId: moderatorId } = this;

		await ModerationReports.hideUserReportsByUserId(userId, moderatorId, sanitizedReason, action);

		return API.v1.success();
	},
);

// TODO: IModerationAudit defines `ts` as `Date | string` which generates a oneOf in JSON Schema.
// When the aggregation returns `ts` as an ISO date string, it matches both `Date` (format: "date-time")
// and `string` schemas simultaneously, causing AJV oneOf validation to fail with "passingSchemas: 0,1".
// Until the core-typings type is revised (either narrowing `ts` to `string` to match what MongoDB
// aggregation actually returns, or adjusting the AJV schema generation for union types), we use a
// relaxed inline schema here that accepts `ts` as a string.
const reportsByMsgIdResponseSchema = ajv.compile<{
	reports: Pick<IModerationReport, '_id' | 'description' | 'reportedBy' | 'ts' | 'room'>[];
	count: number;
	offset: number;
	total: number;
}>({
	type: 'object',
	properties: {
		reports: { type: 'array', items: { type: 'object' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['reports', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'moderation.reports',
	{
		summary: 'Get Reports of a Message',
		tags: ['Moderation'],
		description: `Retrieve all the reports of a single message. A message can have many reports.
Permission required: \`view-moderation-console\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.2.0            | Added       |`,
		examples: {
			query: {
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					'Success Example': {
						value: {
							reports: [
								{
									_id: '64ef0f992c26843a68c1f785',
									description: `test report
`,
									reportedBy: {
										_id: 'rbAXPnMktTFbNpwtJ',
										username: 'test.test',
										name: 'test test',
										createdAt: '2023-02-20T13:42:07.119Z',
									},
									room: {
										_id: '5fRTXMt7DMJbpPJfhrbAXPnMktTFbNpwtJ',
										t: 'd',
									},
									ts: '2023-08-30T09:44:57.912Z',
								},
							],
							count: 1,
							offset: 0,
							total: 1,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			selector:
				"Case-insensitive text matched against the reported message, the report description and the message author's username or name.",
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'How many items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			msgId: 'The ID of the message to fetch reports for.',
		},
		authRequired: true,
		permissionsRequired: ['view-moderation-console'],
		query: isReportsByMsgIdParams,
		response: {
			200: reportsByMsgIdResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { msgId } = this.queryParams;

		const { count = 50, offset = 0 } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();
		const { selector = '' } = this.queryParams;

		const escapedSelector = escapeRegExp(selector);

		const { cursor, totalCount } = ModerationReports.findReportsByMessageId(msgId, escapedSelector, { count, sort, offset });

		const [reports, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			reports,
			count: reports.length,
			offset,
			total,
		});
	},
);

API.v1.get(
	'moderation.reportInfo',
	{
		summary: 'Get Report Information',
		tags: ['Moderation'],
		description: `Get more details of a single report.
Permission required: \`view-moderation-console\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.2.0            | Added       |`,
		parameterDescriptions: {
			reportId: 'The ID of the report to fetch details for.',
		},
		authRequired: true,
		permissionsRequired: ['view-moderation-console'],
		query: isReportInfoParams,
		response: {
			200: reportInfoResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { reportId } = this.queryParams;

		const report = await ModerationReports.findOneById(reportId);

		if (!report) {
			return API.v1.failure('error-report-not-found');
		}

		return API.v1.success({ report });
	},
);

API.v1.post(
	'moderation.reportUser',
	{
		summary: 'Report User',
		tags: ['Users'],
		description: `Report a user for offensive messages in the workspace.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|6.4.0            | Added       |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						userId: 'ByehQjC44FwMeiLbX',
						description: 'test',
					},
				},
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'userId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isModerationReportUserPost,
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { userId, description } = this.bodyParams;

		const {
			user: { _id, name, username, createdAt },
		} = this;

		const reportedUser = await Users.findOneById(userId, {
			projection: { _id: 1, name: 1, username: 1, emails: 1, createdAt: 1 },
		});

		if (!reportedUser) {
			return API.v1.failure('Invalid user id provided.');
		}

		await ModerationReports.createWithDescriptionAndUser(reportedUser, description, { _id, name, username, createdAt });

		return API.v1.success();
	},
);

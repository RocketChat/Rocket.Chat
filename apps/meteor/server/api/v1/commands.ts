import { Apps } from '@rocket.chat/apps';
import type { SlashCommand, SlashCommandPreviewItem } from '@rocket.chat/core-typings';
import { Messages } from '@rocket.chat/models';
import { Random } from '@rocket.chat/random';
import {
	ajv,
	ajvQuery,
	paginatedResponseProperties,
	paginationQueryProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import objectPath from 'object-path';

import { canAccessRoomIdAsync } from '../../lib/authorization/canAccessRoom';
import { slashCommands } from '../../lib/utils/slashCommand';
import { executeSlashCommandPreview } from '../../meteor-methods/messages/executeSlashCommandPreview';
import { getSlashCommandPreviews } from '../../meteor-methods/messages/getSlashCommandPreviews';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';
import { getPaginationItems } from '../lib/getPaginationItems';

type CommandsGetParams = { command: string };

const CommandsGetParamsSchema = {
	type: 'object',
	properties: {
		command: { type: 'string' },
	},
	required: ['command'],
	additionalProperties: false,
};

const isCommandsGetParams = ajvQuery.compile<CommandsGetParams>(CommandsGetParamsSchema);

const commandsListResponseSchema = ajv.compile<{
	commands: SlashCommand[];
	appsLoaded: boolean;
	offset: number;
	count: number;
	total: number;
}>({
	type: 'object',
	properties: {
		commands: {
			type: 'array',
			items: { $ref: '#/components/schemas/SlashCommand' },
		},
		appsLoaded: { type: 'boolean' },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['commands', 'appsLoaded', 'offset', 'count', 'total', 'success'],
	additionalProperties: false,
});

type CommandsListParams = {
	offset?: number;
	count?: number;
	sort?: string;
};

const isCommandsListParams = ajvQuery.compile<CommandsListParams>({
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: { type: 'string', nullable: true },
	},
	additionalProperties: false,
});

const commandsEndpoints = API.v1
	.get(
		'commands.get',
		{
			summary: 'Get Slash Command',
			tags: ['Commands'],
			description: `Get details of a specific slash command.
### Changelog
| Version      | Description |
| ---------------- | ------------|
|0.60.2       | Added       |`,
			examples: {
				query: {
					command: 'me',
				},
				response: {
					200: {
						Success: {
							value: {
								command: {
									command: 'me',
									params: 'your_message',
									description: 'Displays_action_text',
									clientOnly: false,
								},
								success: true,
							},
						},
					},
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The query param "command" must be provided.',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				command: 'The name of the command.',
			},
			authRequired: true,
			query: isCommandsGetParams,
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				200: ajv.compile<{
					command: Pick<SlashCommand, 'clientOnly' | 'command' | 'description' | 'params' | 'providesPreview'>;
					success: true;
				}>({
					type: 'object',
					properties: {
						command: {
							type: 'object',
							properties: {
								clientOnly: { type: 'boolean' },
								command: { type: 'string' },
								description: { type: 'string' },
								params: { type: 'string' },
								providesPreview: { type: 'boolean' },
							},
							required: ['command', 'providesPreview'],
							additionalProperties: false,
						},
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['command', 'success'],
					additionalProperties: false,
				}),
			},
		},

		async function action() {
			const params = this.queryParams;

			const cmd = slashCommands.commands[params.command.toLowerCase()];

			if (!cmd) {
				return API.v1.failure(`There is no command in the system by the name of: ${params.command}`);
			}

			return API.v1.success({
				command: {
					command: cmd.command,
					description: cmd.description,
					params: cmd.params,
					clientOnly: cmd.clientOnly,
					providesPreview: cmd.providesPreview,
				},
			});
		},
	)
	.get(
		'commands.list',
		{
			summary: 'List Slash Commands',
			tags: ['Commands'],
			description: `Lists all available slash commands.
### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
|0.60.2      | Added       |`,
			examples: {
				query: {
					count: 50,
					offset: 50,
				},
				response: {
					200: {
						Success: {
							value: {
								commands: [
									{
										command: 'invite-all-from',
										clientOnly: false,
									},
									{
										command: 'slackbridge-import',
										clientOnly: false,
									},
									{
										command: 'gimme',
										params: 'your_message_optional',
										description: 'Slash_Gimme_Description',
										clientOnly: false,
									},
									{
										command: 'lennyface',
										params: 'your_message_optional',
										description: 'Slash_LennyFace_Description',
										clientOnly: false,
									},
									{
										command: 'shrug',
										params: 'your_message_optional',
										description: 'Slash_Shrug_Description',
										clientOnly: false,
									},
									{
										command: 'tableflip',
										params: 'your_message_optional',
										description: 'Slash_Tableflip_Description',
										clientOnly: false,
									},
									{
										command: 'unflip',
										params: 'your_message_optional',
										description: 'Slash_TableUnflip_Description',
										clientOnly: false,
									},
									{
										command: 'create',
										clientOnly: false,
									},
									{
										command: 'help',
										clientOnly: false,
									},
									{
										command: 'invite',
										clientOnly: false,
									},
									{
										command: 'invite-all-to',
										clientOnly: false,
									},
									{
										command: 'archive',
										clientOnly: false,
									},
									{
										command: 'join',
										clientOnly: false,
									},
									{
										command: 'kick',
										clientOnly: false,
									},
									{
										command: 'leave',
										clientOnly: false,
									},
									{
										command: 'part',
										clientOnly: false,
									},
									{
										command: 'me',
										params: 'your_message',
										description: 'Displays_action_text',
										clientOnly: false,
									},
									{
										command: 'msg',
										clientOnly: false,
									},
									{
										command: 'mute',
										clientOnly: false,
									},
									{
										command: 'unmute',
										clientOnly: false,
									},
									{
										command: 'topic',
										params: 'Slash_Topic_Params',
										description: 'Slash_Topic_Description',
										clientOnly: false,
									},
									{
										command: 'unarchive',
										clientOnly: false,
									},
								],
								offset: 0,
								count: 22,
								total: 22,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				count:
					'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				sort: `Sort the commands in ascending (\`1\`) or descending (\`-1\`) order. The value must be entered as a JSON string. The options are as follows:
 * \`command\`: Sort by command name. For example, \`sort={"command":1}\`
 * \`description\`: Sort by description. For example, \`sort={"description":-1}\``,
			},
			authRequired: true,
			query: isCommandsListParams,
			response: {
				200: commandsListResponseSchema,
				202: commandsListResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			if (!Apps.self?.isLoaded()) {
				return API.v1.success(
					{
						commands: [],
						appsLoaded: false as const,
						offset: 0,
						count: 0,
						total: 0,
						success: true as const,
					},
					202,
				);
			}

			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();

			const commands = Object.values(slashCommands.commands);

			// Read before paging: `processQueryOptionsOnResult` splices in place, so afterwards
			// `commands` is the page rather than the collection.
			const total = commands.length;

			const page = processQueryOptionsOnResult(commands, {
				sort: sort || { name: 1 },
				skip: offset,
				limit: count,
			});

			return API.v1.success({
				commands: page,
				appsLoaded: true as const,
				offset,
				count: page.length,
				total,
			});
		},
	);

/* @deprecated */
const processQueryOptionsOnResult = <T extends { _id?: string } & Record<string, any>, F extends keyof T>(
	result: T[],
	options: {
		fields?: {
			[key in F]?: 1 | 0;
		};
		sort?: {
			[key: string]: 1 | -1;
		};
		limit?: number;
		skip?: number;
	} = {},
): Pick<T, F>[] => {
	if (result === undefined || result === null) {
		return [];
	}

	if (Array.isArray(result)) {
		if (options.sort) {
			result = result.sort((a, b) => {
				let r = 0;
				for (const field in options.sort) {
					if (Object.hasOwn(options.sort, field)) {
						const direction = options.sort[field];
						let valueA;
						let valueB;
						if (field.indexOf('.') > -1) {
							valueA = objectPath.get(a, field);
							valueB = objectPath.get(b, field);
						} else {
							valueA = a[field];
							valueB = b[field];
						}
						if (valueA > valueB) {
							r = direction;
							break;
						}
						if (valueA < valueB) {
							r = -direction;
							break;
						}
					}
				}
				return r;
			});
		}

		if (typeof options.skip === 'number') {
			result.splice(0, options.skip);
		}

		if (typeof options.limit === 'number' && options.limit !== 0) {
			result.splice(options.limit);
		}
	}

	const fieldsToRemove: F[] = [];
	const fieldsToGet: F[] = [];

	if (options.fields) {
		// oxlint-disable-next-line typescript/no-for-in-array -- iterating field names would turn on a projection no caller uses; removal tracked in CORE-3042
		for (const field in Object.keys(options.fields)) {
			if (Object.hasOwn(options.fields, field)) {
				if (options.fields[field as F] === 0) {
					fieldsToRemove.push(field as F);
				} else if (options.fields[field as F] === 1) {
					fieldsToGet.push(field as F);
				}
			}
		}
	}

	if (fieldsToGet.length > 0 && fieldsToGet.indexOf('_id' as F) === -1) {
		fieldsToGet.push('_id' as F);
	}

	const pickFields = <F extends keyof T>(obj: T, fields: F[]): Pick<T, F> => {
		const picked: Partial<T> = {};
		fields.forEach((field: F) => {
			if (String(field).indexOf('.') !== -1) {
				objectPath.set(picked, String(field), objectPath.get(obj, String(field)));
			} else {
				picked[field] = obj[field];
			}
		});
		return picked as Pick<T, F>;
	};

	if (fieldsToRemove.length > 0 && fieldsToGet.length > 0) {
		console.warn("Can't mix remove and get fields");
		fieldsToRemove.splice(0, fieldsToRemove.length);
	}

	if (fieldsToRemove.length > 0 || fieldsToGet.length > 0) {
		return result.map((record) => {
			if (fieldsToRemove.length > 0) {
				return Object.fromEntries(Object.entries(record).filter(([key]) => !fieldsToRemove.includes(key as F))) as Pick<T, F>;
			}

			return pickFields(record, fieldsToGet);
		});
	}

	return result;
};

const isCommandsRunProps = ajv.compile<{ command: string; params?: string; roomId: string; tmid?: string; triggerId?: string }>({
	type: 'object',
	properties: {
		command: { type: 'string', minLength: 1 },
		params: { type: 'string', nullable: true },
		roomId: { type: 'string', minLength: 1 },
		tmid: { type: 'string', nullable: true },
		triggerId: { type: 'string', nullable: true },
	},
	required: ['command', 'roomId'],
	additionalProperties: false,
});

const commandsRunResponseSchema = ajv.compile<{ result: unknown }>({
	type: 'object',
	properties: {
		result: {},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: true,
});

const isCommandsPreviewGetProps = ajvQuery.compile<{ command: string; params?: string; roomId: string }>({
	type: 'object',
	properties: {
		command: { type: 'string', minLength: 1 },
		params: { type: 'string', nullable: true },
		roomId: { type: 'string', minLength: 1 },
	},
	required: ['command', 'roomId'],
	additionalProperties: false,
});

const commandsPreviewGetResponseSchema = ajv.compile<{ preview: Record<string, unknown> | null }>({
	type: 'object',
	properties: {
		preview: { type: 'object', nullable: true },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: false,
});

const isCommandsPreviewPostProps = ajv.compile<{
	command: string;
	params?: string;
	roomId: string;
	tmid?: string;
	triggerId?: string;
	previewItem: SlashCommandPreviewItem;
}>({
	type: 'object',
	properties: {
		command: { type: 'string', minLength: 1 },
		params: { type: 'string', nullable: true },
		roomId: { type: 'string', minLength: 1 },
		tmid: { type: 'string', nullable: true },
		triggerId: { type: 'string', nullable: true },
		previewItem: {
			type: 'object',
			properties: {
				id: { type: 'string' },
				type: { type: 'string', enum: ['image', 'video', 'audio', 'text', 'other'] },
				value: { type: 'string' },
			},
			required: ['id', 'type', 'value'],
			additionalProperties: false,
		},
	},
	required: ['command', 'roomId', 'previewItem'],
	additionalProperties: false,
});

const commandsPreviewPostResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: false,
});

// Expects a body of: { command: 'gimme', params: 'any string value', roomId: 'value', triggerId: 'value' }
API.v1.post(
	'commands.run',
	{
		summary: 'Execute a Slash Command',
		tags: ['Commands'],
		description: `Execute a slash command in the specified room.
### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0   | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
|3.0.0      | Added \`triggerId\` property       |
|2.0.0      | Added \`tmid\` property      |
|0.60.2      | Added        |`,
		examples: {
			body: {
				Success: {
					value: {
						command: 'unmute',
						roomId: 'ByehQjC44FwMeiLbX',
						params: '@user123',
						tmid: 'Hsj2435g4bvrj4bjh',
						triggerId: 'awovufbukuefzuper',
					},
				},
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'You must provide a command to run.',
						},
					},
				},
				403: {
					'Example 1': {
						value: {
							success: false,
							error: 'You are not allowed to do this',
							errorType: 'error-forbidden',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isCommandsRunProps,
		response: {
			200: commandsRunResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const body = this.bodyParams;

		const cmd = body.command.toLowerCase();
		if (!slashCommands.commands[cmd]) {
			return API.v1.failure('The command provided does not exist (or is disabled).');
		}

		if (!(await canAccessRoomIdAsync(body.roomId, this.userId))) {
			return API.v1.forbidden();
		}

		const params = body.params ? body.params : '';
		if (body.tmid) {
			const thread = await Messages.findOneById(body.tmid);
			if (thread?.rid !== body.roomId) {
				return API.v1.failure('Invalid thread.');
			}
		}

		const message = {
			_id: Random.id(),
			rid: body.roomId,
			msg: `/${cmd} ${params}`,
			...(body.tmid && { tmid: body.tmid }),
		};

		const { triggerId } = body;

		const result = await slashCommands.run({ command: cmd, params, message, triggerId, userId: this.userId });

		return API.v1.success({ result });
	},
);

// Expects these query params: command: 'giphy', params: 'mine', roomId: 'value'
API.v1.get(
	'commands.preview',
	{
		summary: "Get Command's Preview Data",
		tags: ['Commands'],
		description: `Fetches the command's preview data or executes the preview item.

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0   | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |`,
		examples: {
			query: {
				command: 'unmute',
				roomId: 'ByehQjC44FwMeiLbX',
				params: '@user123',
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'You must provide a command to get the previews from.',
						},
					},
				},
				403: {
					'Example 1': {
						value: {
							success: false,
							error: 'You are not allowed to do this',
							errorType: 'error-forbidden',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			command: 'The name of the command to be executed.',
			roomId: 'The ID of the room.',
			params: 'Parameters of the command if required. It is `undefined` by default.',
		},
		authRequired: true,
		query: isCommandsPreviewGetProps,
		response: {
			200: commandsPreviewGetResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const query = this.queryParams;

		const cmd = query.command.toLowerCase();
		if (!slashCommands.commands[cmd]) {
			return API.v1.failure('The command provided does not exist (or is disabled).');
		}

		if (!(await canAccessRoomIdAsync(query.roomId, this.userId))) {
			return API.v1.forbidden();
		}

		const params = query.params ? query.params : '';

		const preview = await getSlashCommandPreviews({
			cmd,
			params,
			msg: { rid: query.roomId },
			userId: this.userId,
		});

		return API.v1.success({ preview: preview ?? null });
	},
);

// Expects a body format of: { command: 'giphy', params: 'mine', roomId: 'value', tmid: 'value', triggerId: 'value', previewItem: { id: 'sadf8' type: 'image', value: 'https://dev.null/gif' } }
API.v1.post(
	'commands.preview',
	{
		summary: "Execute command's preview item",
		tags: ['Commands'],
		description: `### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0   | Returns \`403\` with \`errorType: error-forbidden\` instead of \`400\` when the request is refused.       |
|3.0.0      | Added \`tmid\` and \`triggerId\` fields       |
|0.65.0      | Added|`,
		examples: {
			body: {
				Example: {
					value: {
						command: 'unmute',
						roomId: 'ByehQjC44FwMeiLbX',
						tmid: 'Hsj2435g4bvrj4bjh',
						params: '@user123',
						triggerId: 'awovufbukuefzuper',
						previewItem: {
							id: 'nucobdipokaikazia',
							type: 'image',
							value: 'https://dev.null/gif',
						},
					},
				},
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: 'You must provide a command to run the preview item on.',
						},
					},
				},
				403: {
					'Example 1': {
						value: {
							success: false,
							error: 'You are not allowed to do this',
							errorType: 'error-forbidden',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isCommandsPreviewPostProps,
		response: {
			200: commandsPreviewPostResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const body = this.bodyParams;

		const cmd = body.command.toLowerCase();
		if (!slashCommands.commands[cmd]) {
			return API.v1.failure('The command provided does not exist (or is disabled).');
		}

		if (!(await canAccessRoomIdAsync(body.roomId, this.userId))) {
			return API.v1.forbidden();
		}

		const { params = '' } = body;
		if (body.tmid) {
			const thread = await Messages.findOneById(body.tmid);
			if (thread?.rid !== body.roomId) {
				return API.v1.failure('Invalid thread.');
			}
		}

		const msg = {
			rid: body.roomId,
			...(body.tmid && { tmid: body.tmid }),
		};

		await executeSlashCommandPreview(
			{
				cmd,
				params,
				msg,
				triggerId: body.triggerId,
			},
			body.previewItem,
			this.userId,
		);

		return API.v1.success();
	},
);

export type CommandsEndpoints = ExtractRoutesFromAPI<typeof commandsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends CommandsEndpoints {}
}

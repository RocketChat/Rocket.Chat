import type { IIntegration, IIntegrationHistory, INewIncomingIntegration, INewOutgoingIntegration } from '@rocket.chat/core-typings';
import { Integrations, IntegrationHistory } from '@rocket.chat/models';
import {
	ajv,
	isIntegrationsClearHistoryProps,
	isIntegrationsCreateProps,
	isIntegrationsGetProps,
	isIntegrationsHistoryProps,
	isIntegrationsListProps,
	isIntegrationsRemoveProps,
	isIntegrationsReplayProps,
	isIntegrationsUpdateProps,
	paginatedResponseProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { escapeRegExp } from '@rocket.chat/tools';
import type { Filter } from 'mongodb';

import { clearIntegrationHistoryMethod, replayOutgoingIntegrationMethod } from '../../lib/integrations/functions/clearIntegrationHistory';
import {
	mountIntegrationHistoryQueryBasedOnPermissions,
	mountIntegrationQueryBasedOnPermissions,
} from '../../lib/integrations/lib/mountQueriesBasedOnPermission';
import { addIncomingIntegration } from '../../meteor-methods/integrations/incoming/addIncomingIntegration';
import { deleteIncomingIntegration } from '../../meteor-methods/integrations/incoming/deleteIncomingIntegration';
import { updateIncomingIntegration } from '../../meteor-methods/integrations/incoming/updateIncomingIntegration';
import { addOutgoingIntegration } from '../../meteor-methods/integrations/outgoing/addOutgoingIntegration';
import { deleteOutgoingIntegration } from '../../meteor-methods/integrations/outgoing/deleteOutgoingIntegration';
import { updateOutgoingIntegration } from '../../meteor-methods/integrations/outgoing/updateOutgoingIntegration';
import { API } from '../api';
import { getPaginationItems } from '../lib/getPaginationItems';
import { findOneIntegration } from '../lib/integrations';

const integrationSuccessSchema = ajv.compile<{ integration: IIntegration | null }>({
	type: 'object',
	properties: {
		integration: { oneOf: [{ $ref: '#/components/schemas/IIncomingIntegration' }, { $ref: '#/components/schemas/IOutgoingIntegration' }] },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['integration', 'success'],
	additionalProperties: false,
});

API.v1.post(
	'integrations.create',
	{
		summary: 'Create Integration',
		tags: ['Integration'],
		description: `Use this endpoint to create an incoming or outgoing integration. For details, see <a href='https://docs.rocket.chat/docs/integrations' target='_blank'>Integrations</a>.

From Rocket.Chat 9.0.0, scripts are stored and run as written, without Babel. Existing scripts keep their transpiled version until they're edited and saved on Rocket.Chat 9.0.0 or later. See <a href='https://docs.rocket.chat/docs/integrations#script-compatibility' target='_blank'>Script compatibility</a> for the script patterns that must be updated.

Permissions required to create incoming integrations:
* \`manage-incoming-integrations\`
* \`manage-own-incoming-integrations\`

Permissions required to create outgoing integrations:
* \`manage-outgoing-integrations\`
* \`manage-own-outgoing-integrations\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0            | Removed \`skipTranspile\`.       |
|8.4.0            | Added \`skipTranspile\` field to opt-out of Babel transpilation |
|1.1.0            | Separate permissions in incoming and outgoing.       |
|0.49.0            | Added       |`,
		examples: {
			body: {
				'Incoming integration example': {
					value: {
						type: 'webhook-incoming',
						username: 'test.cat',
						channel: '#general',
						scriptEnabled: true,
						name: 'test.cat',
						enabled: true,
					},
				},
				'Outgoing integration example': {
					value: {
						type: 'webhook-outgoing',
						username: 'test.cat',
						channel: '#general',
						scriptEnabled: true,
						name: 'test.cat',
						enabled: true,
						event: 'sendMessage',
						urls: ['https://text2gif.guggy.com/guggify'],
					},
				},
			},
			response: {
				200: {
					'Incoming integration example': {
						value: {
							integration: {
								type: 'webhook-incoming',
								username: 'test.cat',
								channel: ['#general'],
								scriptEnabled: true,
								name: 'test.cat',
								enabled: true,
								scriptEngine: 'isolated-vm',
								overrideDestinationChannelEnabled: false,
								token: 'XuHp73MccmCvJ9m3fKdQK6HKW9tjhBcbTKKHCSSLsv7qn4fk',
								userId: 'CkCPNcvsvCDfmWLqC',
								_createdAt: '2024-01-10T14:12:07.739Z',
								_createdBy: {
									_id: 'CkCPNcvsvCDfmWLqC',
									username: 'test.cat',
								},
								_id: '659ea5b72dd9f928ada3e43e',
							},
							success: true,
						},
					},
					'Outgoing integration example': {
						value: {
							integration: {
								type: 'webhook-outgoing',
								username: 'test.cat',
								channel: ['#general'],
								scriptEnabled: true,
								name: 'test.cat',
								enabled: true,
								event: 'sendMessage',
								urls: ['https://text2gif.guggy.com/guggify'],
								scriptEngine: 'isolated-vm',
								userId: 'CkCPNcvsvCDfmWLqC',
								_createdAt: '2024-01-10T14:12:52.201Z',
								_createdBy: {
									_id: 'CkCPNcvsvCDfmWLqC',
									username: 'test.cat',
								},
								_id: '659ea5e42dd9f928ada3e451',
							},
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: `must have required property 'type'
 must have required property 'type'
 must match exactly one schema in oneOf [error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: `must have required property 'username'
 must have required property 'username'
 must match exactly one schema in oneOf [error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isIntegrationsCreateProps,
		response: {
			200: integrationSuccessSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		switch (this.bodyParams.type) {
			case 'webhook-outgoing':
				return API.v1.success({
					integration: await addOutgoingIntegration(this.userId, this.bodyParams as INewOutgoingIntegration),
				});
			case 'webhook-incoming':
				return API.v1.success({
					integration: await addIncomingIntegration(this.userId, this.bodyParams as INewIncomingIntegration),
				});
			default:
				return API.v1.failure('Invalid integration type.');
		}
	},
);

API.v1.get(
	'integrations.history',
	{
		summary: 'Get Integration History',
		tags: ['Integration'],
		description: `Any of the following permissions is required:
 * \`manage-incoming-integrations\`
 * \`manage-own-incoming-integrations\`
 * \`manage-outgoing-integrations\`
 * \`manage-own-outgoing-integrations\`
 
 The endpoint returns the integration history based on the user permissions.
 ### Changelog
 |Version      | Description | 
 | ---------------- | ------------|
 |9.0.0            | Removed the \`fields\` and \`query\` parameters.       |
 |1.1.0            | Separate permissions in incoming and outgoing.       |
 |0.53.0            | Added       |`,
		examples: {
			query: {
				id: 'nvdQuJQ6tE9HRFBzd',
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					'Example 1': {
						value: {
							history: [],
							offset: 0,
							items: 0,
							total: 0,
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'id' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			id: 'The integration ID.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		query: isIntegrationsHistoryProps,
		permissionsRequired: {
			GET: { permissions: ['manage-outgoing-integrations', 'manage-own-outgoing-integrations'], operation: 'hasAny' },
		},
		response: {
			200: ajv.compile<{ history: IIntegrationHistory[]; offset: number; items: number; count: number; total: number }>({
				type: 'object',
				properties: {
					history: { type: 'array', items: { $ref: '#/components/schemas/IIntegrationHistory' } },
					...paginatedResponseProperties,
					items: { type: 'number' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['history', 'offset', 'items', 'count', 'total', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { userId, queryParams } = this;

		if (!queryParams.id || queryParams.id.trim() === '') {
			return API.v1.failure('Invalid integration id.');
		}

		const { id } = queryParams;
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields: projection } = await this.parseJsonQuery();
		const ourQuery = await mountIntegrationHistoryQueryBasedOnPermissions(userId, id);

		const { cursor, totalCount } = IntegrationHistory.findPaginated(ourQuery, {
			sort: sort || { _updatedAt: -1 },
			skip: offset,
			limit: count,
			projection,
		});

		const [history, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			history,
			offset,
			items: history.length,
			count: history.length,
			total,
		});
	},
);

API.v1.get(
	'integrations.list',
	{
		summary: 'Get List of Integrations',
		tags: ['Integration'],
		description: `Any of the following permissions is required:
* \`manage-incoming-integrations\`
* \`manage-own-incoming-integrations\`
* \`manage-outgoing-integrations\`
* \`manage-own-outgoing-integrations\`

The endpoint returns the integrations based on the user permissions.
### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.0.0            | Removed the \`fields\` and \`query\` parameters.       |
|7.0.0            | Added \`name\` and \`type\` query parameters for filtering.       |
|1.1.0            | Separate permissions in incoming and outgoing.       |
|0.49.0            | Added       |`,
		examples: {
			query: {
				offset: 50,
				count: 50,
				name: 'test',
				type: 'webhook-incoming',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							integrations: [
								{
									_id: 'WMQDChpnYTRmFre9h',
									enabled: true,
									username: 'rocket.cat',
									alias: 'Guggy',
									avatar: 'https://image.crisp.im/avatar/website/17651a90-e082-43f6-b308-957cea6e323c/128',
									name: 'Guggy',
									triggerWords: ['!guggy', 'guggy', 'gif+'],
									urls: ['http://text2gif.guggy.com/guggify'],
									token: 'aobEdbYhXfu5hkeqG',
									script: '...',
									scriptEnabled: true,
									impersonateUser: false,
									scriptCompiled: '...',
									scriptError: null,
									type: 'webhook-outgoing',
									userId: 'rocket.cat',
									channel: [],
									_createdAt: '2017-01-05T17:06:05.660Z',
									_createdBy: {
										username: 'graywolf336',
										_id: 'R4jgcQaQhvvK6K3iY',
									},
									_updatedAt: '2017-01-05T17:06:05.660Z',
								},
								{
									_id: '3aazpZ2WzoBP8msi9',
									type: 'webhook-outgoing',
									name: 'Testing via REST API',
									enabled: false,
									username: 'rocket.cat',
									urls: ['http://text2gif.guggy.com/guggify'],
									scriptEnabled: false,
									userId: 'rocket.cat',
									channel: [],
									_createdAt: '2017-01-06T13:23:46.018Z',
									_createdBy: {
										username: 'graywolf336',
										_id: 'R4jgcQaQhvvK6K3iY',
									},
									_updatedAt: '2017-01-06T13:23:46.018Z',
								},
							],
							offset: 0,
							items: 2,
							total: 2,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			name: 'Filter list by the name of the integration.',
			type: 'Filter list by the type of the integration. It can be `webhook-outgoing` or `webhook-incoming`.',
			sort: `Sort the results in ascending (\`1\`) or descending order (\`-1\`). By default, the results are sorted in descending order of timestamp (\`{"ts": -1}\`). The additional options for the sort parameter are:
 * \`name\`: Sort by the integration name. \`sort={"name": 1}\` or \`sort={"name": -1}\`
 * \`channel\`: Sort by target channel. \`sort={"channel": 1}\` or \`sort={"channel": -1}\`
 * \`_createdAt\`: Sort by date of creation. \`sort={"_createdAt": 1}\` or \`sort={"_createdAt": -1}\`
 * \`_createdBy\`: Sort by user who created the integration. \`sort={"_createdBy": 1}\` or \`sort={"_createdBy": -1}\`
 * \`username\`: Sort by the value in the "post-as" username field. \`sort={"username": 1}\` or \`sort={"username": -1}\`
 * You can also use multiple options for one sort query. For example, \`sort={"_createdAt": -1, "name": 1}\`. This sorts by creation date in descending order, then by name in ascending order.`,
		},
		authRequired: true,
		query: isIntegrationsListProps,
		permissionsRequired: {
			GET: {
				permissions: [
					'manage-outgoing-integrations',
					'manage-own-outgoing-integrations',
					'manage-incoming-integrations',
					'manage-own-incoming-integrations',
				],
				operation: 'hasAny',
			},
		},
		response: {
			200: ajv.compile<{ integrations: IIntegration[]; offset: number; items: number; count: number; total: number }>({
				type: 'object',
				properties: {
					integrations: {
						type: 'array',
						items: {
							oneOf: [{ $ref: '#/components/schemas/IIncomingIntegration' }, { $ref: '#/components/schemas/IOutgoingIntegration' }],
						},
					},
					...paginatedResponseProperties,
					items: { type: 'number' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['integrations', 'offset', 'items', 'count', 'total', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort, fields } = await this.parseJsonQuery();
		const { name, type } = this.queryParams;

		const filter = {
			...(name ? { name: { $regex: escapeRegExp(name), $options: 'i' } } : {}),
			...(type ? { type } : {}),
		};

		const ourQuery = Object.assign(await mountIntegrationQueryBasedOnPermissions(this.userId), filter) as Filter<IIntegration>;

		const { cursor, totalCount } = Integrations.findPaginated(ourQuery, {
			sort: sort || { ts: -1 },
			skip: offset,
			limit: count,
			projection: fields,
		});

		const [integrations, total] = await Promise.all([cursor.toArray(), totalCount]);

		return API.v1.success({
			integrations,
			offset,
			items: integrations.length,
			count: integrations.length,
			total,
		});
	},
);

API.v1.post(
	'integrations.remove',
	{
		summary: 'Remove Integration',
		tags: ['Integration'],
		description: `Remove an integration from the workspace.

Any of the following permissions is required:
* \`manage-incoming-integrations\`
* \`manage-own-incoming-integrations\`
* \`manage-outgoing-integrations\`
* \`manage-own-outgoing-integrations\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|1.1.0            | Separate permissions in incoming and outgoing.       |
|0.49.0            | Added       |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						integrationId: 'oNLthAt9RwMw39N2B',
						type: 'webhook-outgoing',
					},
				},
			},
			response: {
				200: {
					'Incoming integration example': {
						value: {
							integration: {
								type: 'webhook-incoming',
								username: 'rocket.cat',
								channel: false,
								scriptEnabled: 'sendMessage',
								name: 'sendMessage',
								enabled: 'sendMessage',
							},
						},
					},
					'Outgoing integration example': {
						value: {
							integration: {
								_id: 'oNLthAt9RwMw39N2B',
								type: 'webhook-outgoing',
								name: 'Testing via REST API',
								enabled: false,
								username: 'rocket.cat',
								urls: ['http://text2gif.guggy.com/guggify'],
								scriptEnabled: false,
								userId: 'rocket.cat',
								channel: [],
								_createdAt: '2017-01-06T13:42:14.143Z',
								_createdBy: {
									username: 'graywolf336',
									_id: 'R4jgcQaQhvvK6K3iY',
								},
								_updatedAt: '2017-01-06T13:42:14.144Z',
							},
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: `must have required property 'type'
 must have required property 'type'
 must have required property 'type'
 must match exactly one schema in oneOf [error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: `must have required property 'integrationId'
 must have required property 'target_url'
 must have required property 'integrationId'
 must match exactly one schema in oneOf [error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
					'Example 3': {
						value: {
							success: false,
							error: 'No integration found.',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isIntegrationsRemoveProps,
		permissionsRequired: {
			POST: {
				permissions: [
					'manage-outgoing-integrations',
					'manage-own-outgoing-integrations',
					'manage-incoming-integrations',
					'manage-own-incoming-integrations',
				],
				operation: 'hasAny',
			},
		},
		response: {
			200: integrationSuccessSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { bodyParams } = this;

		let integration: IIntegration | null = null;
		switch (bodyParams.type) {
			case 'webhook-outgoing': {
				if (!bodyParams.target_url && !bodyParams.integrationId) {
					return API.v1.failure('An integrationId or target_url needs to be provided.');
				}

				if (bodyParams.target_url) {
					integration = await Integrations.findOne({ urls: bodyParams.target_url });
				} else if (bodyParams.integrationId) {
					integration = await Integrations.findOne({ _id: bodyParams.integrationId });
				}

				if (!integration) {
					return API.v1.failure('No integration found.');
				}

				const outgoingId = integration._id;

				await deleteOutgoingIntegration(outgoingId, this.userId);

				return API.v1.success({
					integration,
				});
			}
			case 'webhook-incoming': {
				integration = await Integrations.findOne({ _id: bodyParams.integrationId });

				if (!integration) {
					return API.v1.failure('No integration found.');
				}

				const incomingId = integration._id;
				await deleteIncomingIntegration(incomingId, this.userId);

				return API.v1.success({
					integration,
				});
			}
			default:
				return API.v1.failure('Invalid integration type.');
		}
	},
);

API.v1.get(
	'integrations.get',
	{
		summary: 'Get Integration',
		tags: ['Integration'],
		description: `Get the information of a specific incoming or outgoing integration.

Permissions required:
* \`manage-incoming-integrations\`
* \`manage-own-incoming-integrations\`
* \`manage-outgoing-integrations\`
* \`manage-own-outgoing-integrations\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|2.4.0            | Added       |`,
		examples: {
			query: {
				integrationId: 'ByehQjC44FwMeiLbX',
				createdBy: 'fn5u45ui34fvb',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							integration: {
								_id: '659ea5e42dd9f928ada3e451',
								type: 'webhook-outgoing',
								username: 'test.cat',
								channel: ['#general'],
								scriptEnabled: true,
								name: 'test.cat',
								enabled: true,
								event: 'sendMessage',
								urls: ['https://text2gif.guggy.com/guggify'],
								scriptEngine: 'isolated-vm',
								userId: 'CkCPNcvsvCDfmWLqC',
								_createdAt: '2024-01-10T14:12:52.201Z',
								_createdBy: {
									_id: 'CkCPNcvsvCDfmWLqC',
									username: 'test.cat',
								},
								_updatedAt: '2024-01-10T14:12:52.203Z',
							},
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'integrationId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: 'The integration does not exists.',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			integrationId: 'The integration ID.',
			createdBy: 'The user ID who created the integration.',
		},
		authRequired: true,
		query: isIntegrationsGetProps,
		response: {
			200: ajv.compile<{ integration: IIntegration | null }>({
				type: 'object',
				properties: {
					integration: {
						oneOf: [{ $ref: '#/components/schemas/IIncomingIntegration' }, { $ref: '#/components/schemas/IOutgoingIntegration' }],
					},
					success: { type: 'boolean', enum: [true] },
				},
				required: ['integration', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { integrationId, createdBy } = this.queryParams;
		if (!integrationId) {
			return API.v1.failure('The query parameter "integrationId" is required.');
		}

		return API.v1.success({
			integration: await findOneIntegration({
				userId: this.userId,
				integrationId,
				createdBy,
			}),
		});
	},
);

API.v1.put(
	'integrations.update',
	{
		summary: 'Update Integration',
		tags: ['Integration'],
		description: `Update an existing integration.

From Rocket.Chat 9.0.0, scripts are stored and run as written, without Babel. Existing scripts keep their transpiled version until they're edited and saved on Rocket.Chat 9.0.0 or later. See <a href='https://docs.rocket.chat/docs/integrations#script-compatibility' target='_blank'>Script compatibility</a> for the script patterns that must be updated.

Permissions required:
* \`manage-incoming-integrations\`
* \`manage-own-incoming-integrations\`
* \`manage-outgoing-integrations\`
* \`manage-own-outgoing-integrations\`

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.0.0            | Removed \`skipTranspile\`.       |
|8.4.0   | Added \`skipTranspile\` field to opt-out of Babel transpilation |
|3.4.0            | Added       |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						type: 'webhook-incoming',
						name: 'Test',
						enabled: false,
						username: 'rocket.cat',
						scriptEnabled: false,
						channel: '#test',
						integrationId: 'x3tPXa9XXRqW6Xp2M',
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							integration: {
								_id: 'x3tPXa9XXRqW6Xp2M',
								enabled: false,
								channel: ['#test'],
								username: 'rodriq',
								name: 'Test',
								alias: 'Jim',
								avatarUrl: '',
								emoji: ':ghost:',
								scriptEnabled: false,
								script: 'console.log("MANNNNN ---------------------------------------------------------")',
								type: 'webhook-incoming',
								token: 'XYsrkngRr5PBkWhCqJWk5ZfKzQoxSv4QhxkK5trSgJENwbRL',
								userId: 'd26x6zSkaPSe5gCyy',
								_createdAt: '2021-10-22T14:48:46.025Z',
								_createdBy: {
									_id: 'd26x6zSkaPSe5gCyy',
									username: 'rod',
								},
								_updatedAt: '2021-10-22T16:08:39.843Z',
								_updatedBy: {
									_id: 'd26x6zSkaPSe5gCyy',
									username: 'rod',
								},
							},
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: `must have required property 'type'
 must have required property 'type'
 must match exactly one schema in oneOf [error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: `must have required property 'integrationId'
 must have required property 'type'
 must match exactly one schema in oneOf [error-invalid-params]`,
							errorType: 'error-invalid-params',
						},
					},
					'Example 3': {
						value: {
							success: false,
							error: 'No integration found.',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isIntegrationsUpdateProps,
		response: {
			200: integrationSuccessSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { bodyParams } = this;

		let integration: IIntegration | null = null;
		switch (bodyParams.type) {
			case 'webhook-outgoing':
				if (bodyParams.target_url) {
					integration = await Integrations.findOne({ urls: bodyParams.target_url });
				} else if (bodyParams.integrationId) {
					integration = await Integrations.findOne({ _id: bodyParams.integrationId });
				}

				if (!integration) {
					return API.v1.failure('No integration found.');
				}

				await updateOutgoingIntegration(this.userId, integration._id, bodyParams as Parameters<typeof updateOutgoingIntegration>[2]);

				return API.v1.success({
					integration: await Integrations.findOne({ _id: integration._id }),
				});
			case 'webhook-incoming':
				integration = await Integrations.findOne({ _id: bodyParams.integrationId });

				if (!integration) {
					return API.v1.failure('No integration found.');
				}

				await updateIncomingIntegration(
					this.userId,
					integration._id,
					bodyParams as unknown as Parameters<typeof updateIncomingIntegration>[2],
				);

				return API.v1.success({
					integration: await Integrations.findOne({ _id: integration._id }),
				});
			default:
				return API.v1.failure('Invalid integration type.');
		}
	},
);

const voidIntegrationsResponse = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

API.v1.post(
	'integrations.clearHistory',
	{
		summary: 'Clear Integration History',
		tags: ['Integration'],
		description: `Clear the history of an outgoing <a href='https://docs.rocket.chat/docs/integrations' target='_blank'>integration</a>. 

Any of the following permissions is required:
  * \`manage-outgoing-integrations\`
  * \`manage-own-outgoing-integrations\` (clears history only for integrations created by the calling user)

### Changelog
|Version      | Description |
| ---------------- | ------------|
|8.7.0            | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						integrationId: 'nvdQuJQ6tE9HRFBzd',
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							success: true,
						},
					},
				},
				400: {
					'Invalid Parameter': {
						value: {
							success: false,
							error: "must have required property 'integrationId' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
					'Invalid Integration': {
						value: {
							success: false,
							error: 'Invalid integration [error-invalid-integration]',
							errorType: 'error-invalid-integration',
						},
					},
					'Not Authorized for this Integration': {
						value: {
							success: false,
							error: 'Unauthorized [not_authorized]',
							errorType: 'not_authorized',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isIntegrationsClearHistoryProps,
		response: {
			200: voidIntegrationsResponse,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		await clearIntegrationHistoryMethod(this.userId, this.bodyParams.integrationId);
		return API.v1.success();
	},
);

API.v1.post(
	'integrations.replayOutgoing',
	{
		summary: 'Replay Outgoing Integration',
		tags: ['Integration'],
		description: `Replay a history entry of an outgoing <a href='https://docs.rocket.chat/docs/integrations' target='_blank'>integration</a>, triggering the integration again with the recorded data. 

Any of the following permissions is required:
  * \`manage-outgoing-integrations\`
  * \`manage-own-outgoing-integrations\` (replays only integrations created by the calling user)

### Changelog
|Version      | Description |
| ---------------- | ------------|
|8.7.0            | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						integrationId: 'nvdQuJQ6tE9HRFBzd',
						historyId: '8G2GfBz3prSampleId',
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							success: true,
						},
					},
				},
				400: {
					'Invalid Parameter': {
						value: {
							success: false,
							errorType: 'error-invalid-params',
							error: "must have required property 'historyId'",
						},
					},
					'Invalid Integration': {
						value: {
							success: false,
							error: 'Invalid integration [error-invalid-integration]',
							errorType: 'error-invalid-integration',
							details: {
								method: 'replayOutgoingIntegration',
							},
						},
					},
					'Invalid Integration History': {
						value: {
							success: false,
							error: 'Invalid Integration History [error-invalid-integration-history]',
							errorType: 'error-invalid-integration-history',
							details: {
								method: 'replayOutgoingIntegration',
							},
						},
					},
				},
			},
		},
		authRequired: true,
		body: isIntegrationsReplayProps,
		response: {
			200: voidIntegrationsResponse,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { integrationId, historyId } = this.bodyParams;
		await replayOutgoingIntegrationMethod(this.userId, { integrationId, historyId });
		return API.v1.success();
	},
);

import type { IEmailInbox } from '@rocket.chat/core-typings';
import { EmailInbox, Users } from '@rocket.chat/models';
import {
	ajv,
	isEmailInbox,
	isEmailInboxList,
	isEmailInboxSearch,
	paginatedResponseProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { sendTestEmailToInbox } from '../../features/EmailInbox/EmailInbox_Outgoing';
import { API } from '../api';
import { findEmailInboxes, insertOneEmailInbox, removeEmailInbox, updateEmailInbox } from '../lib/emailInbox';
import { getPaginationItems } from '../lib/getPaginationItems';

const paginatedEmailInboxesResponseSchema = ajv.compile<{ emailInboxes: IEmailInbox[]; total: number; count: number; offset: number }>({
	type: 'object',
	properties: {
		emailInboxes: { type: 'array', items: { $ref: '#/components/schemas/IEmailInbox' } },
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['emailInboxes', 'total', 'count', 'offset', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'email-inbox.list',
	{
		summary: 'List Email Inbox',
		tags: ['Email Inbox'],
		description: `Gets Omnichannel email inbox list.

Permissions required:- \`manage-email-inbox\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|9.0.0   | Removed the \`fields\` and \`query\` parameters.       |
|3.11.0-rc.0         | Added       |`,
		examples: {
			query: {
				offset: 50,
				count: 50,
			},
			response: {
				200: {
					Success: {
						value: {
							emailInboxes: [
								{
									_id: '60197e8ff82d6c83b96c53ff',
									active: false,
									name: 'Rocket.Chat sample account',
									email: 'info@rocket.chat',
									description: '',
									senderInfo: '',
									department: 'GgYvrkAF63aeQmsh4',
									smtp: {
										server: 'smtp.gmail.com',
										port: 465,
										username: 'info@rocket.chat',
										password: 'kkviepoenakbccwf',
										secure: true,
									},
									imap: {
										server: 'imap.gmail.com',
										port: 993,
										username: 'info@rocket.chat',
										password: 'kkviepoenakbccwf',
										secure: true,
									},
									_createdAt: '2021-02-02T16:32:15.069Z',
									_updatedAt: '2021-09-06T17:43:49.257Z',
									_createdBy: {
										_id: 'JxemcN9PDCdfzJeZr',
										username: 'renato.becker',
									},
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
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		permissionsRequired: ['manage-email-inbox'],
		query: isEmailInboxList,
		response: {
			200: paginatedEmailInboxesResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();
		const emailInboxes = await findEmailInboxes({ pagination: { offset, count, sort } });

		return API.v1.success(emailInboxes);
	},
);

API.v1.post(
	'email-inbox',
	{
		summary: 'Set Email Inbox',
		tags: ['Email Inbox'],
		description: `Configure the Omnichannel email inbox for your server.

Permissions required:- \`manage-email-inbox\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|3.11.0-rc.0         | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						name: 'new email',
						email: 'mdyemaasil@rocket.chat',
						active: false,
						description: 'This email has been set',
						senderInfo: 'email sender',
						department: 'awesome department',
						smtp: {
							password: '10fae4dc374fb87d',
							port: 25,
							secure: true,
							server: 'smtp.mailtrap.io',
							username: 'b5ef5safd6cb806c',
						},
						imap: {
							password: '10fae4374sdfb87d',
							port: 993,
							secure: true,
							server: 'imap.mailtrap.io',
							username: 'b5ef5aafd6cb806c',
						},
					},
				},
			},
			response: {
				200: {
					Success: {
						value: {
							_id: 'JdVkn_dkOlms_',
							success: true,
						},
					},
				},
				400: {
					'Duplicate': {
						value: {
							success: false,
							error: 'E11000 duplicate key error index: rocketchat.rocketchat_email_inbox.$email_1 dup key: { : "mdyemail@rocket.chat" }',
						},
					},
					'Invalid Inbox': {
						value: {
							success: false,
							error: 'error-invalid-email-inbox',
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: ['manage-email-inbox'],
		body: isEmailInbox,
		response: {
			200: ajv.compile<{ _id: string }>({
				type: 'object',
				properties: { _id: { type: 'string' }, success: { type: 'boolean', enum: [true] } },
				required: ['_id', 'success'],
				additionalProperties: false,
			}),
			400: ajv.compile({
				type: 'object',
				properties: { success: { type: 'boolean', enum: [false] }, error: { type: 'string' } },
				required: ['success', 'error'],
				additionalProperties: false,
			}),
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const body = this.bodyParams;
		const maxRetries =
			'maxRetries' in body.imap && typeof (body.imap as { maxRetries?: number }).maxRetries === 'number'
				? (body.imap as { maxRetries: number }).maxRetries
				: 5;
		const emailInboxParams = {
			...body,
			imap: {
				...body.imap,
				maxRetries,
			},
		};

		let _id: string;

		if (!emailInboxParams?._id) {
			const { insertedId } = await insertOneEmailInbox(this.userId, emailInboxParams);

			if (!insertedId) {
				return API.v1.failure('Failed to create email inbox');
			}

			_id = insertedId;
		} else {
			const emailInbox = await updateEmailInbox({ ...emailInboxParams, _id: emailInboxParams._id });

			if (!emailInbox?._id) {
				return API.v1.failure('Failed to update email inbox');
			}

			_id = emailInbox._id;
		}

		return API.v1.success({ _id });
	},
);

API.v1.get(
	'email-inbox/:_id',
	{
		summary: 'Get Email Inbox by ID',
		tags: ['Email Inbox'],
		description: `Gets Omnichannel email inbox by ID.

Permissions required: \`manage-email-inbox\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|5.3.0       | Not Found Error Added       |
|3.11.0-rc.0         | Added       |`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							_id: '60197e8ff82d6c83b96c53ff',
							active: false,
							name: 'Rocket.Chat sample account',
							email: 'info@rocket.chat',
							description: '',
							senderInfo: '',
							department: 'GgYvrkAF63aeQmsh4',
							smtp: {
								server: 'smtp.gmail.com',
								port: 465,
								username: 'info@rocket.chat',
								password: 'kkviepoenakbccwf',
								secure: true,
							},
							imap: {
								server: 'imap.gmail.com',
								port: 993,
								username: 'info@rocket.chat',
								password: 'kkviepoenakbccwf',
								secure: true,
							},
							_createdAt: '2021-02-02T16:32:15.069Z',
							_updatedAt: '2021-09-06T17:43:49.257Z',
							_createdBy: {
								_id: 'JxemcN9PDCdfzJeZr',
								username: 'ren.be',
							},
							success: true,
						},
					},
				},
				400: {
					'Resource not found': {
						value: {
							success: false,
							error: 'Resource not found',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			_id: 'Enter the email inbox ID.',
		},
		authRequired: true,
		permissionsRequired: ['manage-email-inbox'],
		response: {
			200: ajv.compile<IEmailInbox | null>({
				oneOf: [
					{
						allOf: [
							{ $ref: '#/components/schemas/IEmailInbox' },
							{
								type: 'object',
								properties: {
									success: { type: 'boolean', enum: [true] },
								},
								required: ['success'],
							},
						],
					},
					{ type: 'null' },
				],
			}),
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const { _id } = this.urlParams;
		if (!_id) {
			throw new Error('error-invalid-param');
		}
		const emailInbox = await EmailInbox.findOneById(_id);

		if (!emailInbox) {
			return API.v1.notFound();
		}

		return API.v1.success(emailInbox);
	},
);

API.v1.delete(
	'email-inbox/:_id',
	{
		summary: 'Delete Email Inbox by ID',
		tags: ['Email Inbox'],
		description: `Delete Omnichannel email inbox using ID.

Permissions required: \`manage-email-inbox\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|3.11.0-rc.0         | Added       |`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							_id: '61717dd1066bc500096cb36d',
							success: true,
						},
					},
				},
				400: {
					'Email not found': {
						value: {
							success: false,
							error: 'Resource not found',
						},
					},
				},
			},
		},
		parameterDescriptions: {
			_id: 'Enter the email inbox ID.',
		},
		authRequired: true,
		permissionsRequired: ['manage-email-inbox'],
		response: {
			200: ajv.compile<{ _id: string }>({
				type: 'object',
				properties: { _id: { type: 'string' }, success: { type: 'boolean', enum: [true] } },
				required: ['_id', 'success'],
				additionalProperties: false,
			}),
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const { _id } = this.urlParams;
		if (!_id) {
			throw new Error('error-invalid-param');
		}

		const { deletedCount } = await removeEmailInbox(_id);

		if (!deletedCount) {
			return API.v1.notFound();
		}

		return API.v1.success({ _id });
	},
);

API.v1.get(
	'email-inbox.search',
	{
		summary: 'Search Email Inbox',
		tags: ['Email Inbox'],
		description: `Searches Omnichannel email inbox by email address.

Permissions required: \`manage-email-inbox\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|3.11.0-rc.0         | Added       |`,
		examples: {
			query: {
				email: 'info@rockt.chat',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							emailInbox: {
								_id: '60197e8ff82d6c83b96c53ff',
								active: false,
								name: 'Rocket.Chat sample account',
								email: 'info@rocket.chat',
								description: '',
								senderInfo: '',
								department: 'GgYvrkAF63aeQmsh4',
								smtp: {
									server: 'smtp.gmail.com',
									port: 465,
									username: 'info@rocket.chat',
									password: 'kkviepoenakbccwf',
									secure: true,
								},
								imap: {
									server: 'imap.gmail.com',
									port: 993,
									username: 'info@rocket.chat',
									password: 'kkviepoenakbccwf',
									secure: true,
								},
								_createdAt: '2021-02-02T16:32:15.069Z',
								_updatedAt: '2021-09-06T17:43:49.257Z',
								_createdBy: {
									_id: 'JxemcN9PDCdfzJeZr',
									username: 'renato.becker',
								},
							},
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			email: 'Enter the email inbox address.',
		},
		authRequired: true,
		permissionsRequired: ['manage-email-inbox'],
		query: isEmailInboxSearch,
		response: {
			200: ajv.compile<{ emailInbox: IEmailInbox | null }>({
				type: 'object',
				properties: {
					emailInbox: { oneOf: [{ $ref: '#/components/schemas/IEmailInbox' }, { type: 'null' }] },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['emailInbox', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { email } = this.queryParams;

		const emailInbox = await EmailInbox.findByEmail(email);

		return API.v1.success({ emailInbox });
	},
);

API.v1.post(
	'email-inbox.send-test/:_id',
	{
		summary: 'Send Test Email',
		tags: ['Email Inbox'],
		description: `Send a test email from an Omnichannel email inbox to check its configuration. The workspace sends the email through the inbox's SMTP server to the verified email address of the authenticated user.

The authenticated user must have a verified email address.

A successful response means the workspace queued the email. It doesn't confirm that the email was delivered.

Permission required: \`manage-email-inbox\`

### Changelog
| Version      | Description |
| ---------------- | ------------|
|3.11.0         | Added       |`,
		examples: {
			params: {
				_id: '60197e8ff82d6c83b96c53ff',
			},
			response: {
				200: {
					'Success Example': {
						value: {
							_id: '60197e8ff82d6c83b96c53ff',
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			_id: 'Enter the email inbox ID.',
		},
		authRequired: true,
		permissionsRequired: ['manage-email-inbox'],
		response: {
			200: ajv.compile<{ _id: string }>({
				type: 'object',
				properties: { _id: { type: 'string' }, success: { type: 'boolean', enum: [true] } },
				required: ['_id', 'success'],
				additionalProperties: false,
			}),
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
	},
	async function action() {
		const { _id } = this.urlParams;
		if (!_id) {
			throw new Error('error-invalid-param');
		}
		const emailInbox = await EmailInbox.findOneById(_id);

		if (!emailInbox) {
			return API.v1.notFound();
		}

		const user = await Users.findOneById(this.userId);
		if (!user) {
			return API.v1.notFound();
		}

		await sendTestEmailToInbox(emailInbox, user);

		return API.v1.success({ _id });
	},
);

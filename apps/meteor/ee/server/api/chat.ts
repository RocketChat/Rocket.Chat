import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage, IReadReceiptWithUser } from '@rocket.chat/core-typings';
import { License } from '@rocket.chat/license';
import {
	ajv,
	isChatGetMessageReadReceiptsProps,
	validateBadRequestErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../../../server/api/api';
import { getReadReceiptsFunction } from '../meteor-methods/getReadReceipts';

type GetMessageReadReceiptsProps = {
	messageId: IMessage['_id'];
};

declare module '@rocket.chat/rest-typings' {
	interface Endpoints {
		'/v1/chat.getMessageReadReceipts': {
			GET: (params: GetMessageReadReceiptsProps) => {
				receipts: IReadReceiptWithUser[];
			};
		};
	}
}

const getMessageReadReceiptsResponseSchema = ajv.compile<{ receipts: IReadReceiptWithUser[] }>({
	type: 'object',
	properties: {
		receipts: { type: 'array', items: { $ref: '#/components/schemas/IReadReceiptWithUser' } },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['receipts', 'success'],
	additionalProperties: false,
});

API.v1.get(
	'chat.getMessageReadReceipts',
	{
		summary: 'Get Message Read Receipts',
		tags: ['Chat'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/premium.svg" alt="Premium tag" style="display: block; margin: auto;"></div>

Get the <a href='https://docs.rocket.chat/docs/message-actions#read-receipts' target='_blank'>read receipts</a> of messages.

### Changelog
| Version      | Description |
| ---------------- | ------------|
| 0.63.0          | Added       |`,
		examples: {
			query: {
				offset: 50,
				count: 50,
				messageId: 'ByehQjC44FwMeiLbX',
			},
			response: {
				200: {
					'Example 1': {
						value: {
							receipts: [
								{
									_id: 'HksCYdTpCiM9DZ7Sa',
									roomId: 'GENERAL',
									userId: 'nvw6PBrXTejp4sfQt',
									messageId: 'WyDsZzjk2wHogtWK2',
									ts: '2018-02-26T20:34:03.907Z',
									user: {
										username: 'rocket.cat',
										name: 'Rocket cat',
										_id: 'nvw6PBrXTejp4sfQt',
									},
								},
							],
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							error: "The required 'messageId' param is missing.",
							success: false,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			count:
				'The number of items to return.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			messageId: 'The message id',
		},
		authRequired: true,
		query: isChatGetMessageReadReceiptsProps,
		response: {
			200: getMessageReadReceiptsResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		if (!License.hasModule('message-read-receipt')) {
			throw new ClientSafeError('error-action-not-allowed', 'This is an enterprise feature');
		}

		const { messageId } = this.queryParams;

		return API.v1.success({
			receipts: await getReadReceiptsFunction(messageId, this.userId),
		});
	},
);

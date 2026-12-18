import type { ILivechatContactVisitorAssociation } from '@rocket.chat/core-typings';
import {
	ContactVisitorAssociationSchema,
	ajv,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
	validateSuccessResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { logger } from '../../../lib/omnichannel/logger';
import { changeContactBlockStatus, closeBlockedRoom, ensureSingleContactLicense } from './lib/contacts';

type blockContactProps = {
	visitor: ILivechatContactVisitorAssociation;
};

const blockContactSchema = {
	type: 'object',
	properties: {
		visitor: ContactVisitorAssociationSchema,
	},
	required: ['visitor'],
	additionalProperties: false,
};

const isBlockContactProps = ajv.compile<blockContactProps>(blockContactSchema);

const omnichannelContactsEndpoints = API.v1
	.post(
		'omnichannel/contacts.block',
		{
			summary: 'Block Omnichannel Contact',
			tags: ['Omnichannel Contacts'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto"></div>

Use this endpoint to block an Omnichannel on a specific channel. Permission required: \`block-livechat-contact\``,
			examples: {
				body: {
					'Example 1': {
						value: {
							visitor: {
								visitorId: '68f0d2c201e202fefed83672',
								source: {
									type: 'widget',
								},
							},
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'visitor' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'error-contact-not-found',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['block-livechat-contact'],
			body: isBlockContactProps,
			license: ['livechat-enterprise'],
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			ensureSingleContactLicense();
			const { visitor } = this.bodyParams;
			const { user } = this;

			await changeContactBlockStatus({
				visitor,
				block: true,
			});
			logger.info({
				msg: 'Visitor blocked',
				visitorId: visitor.visitorId,
				userId: user._id,
			});

			await closeBlockedRoom(visitor, user);

			return API.v1.success();
		},
	)
	.post(
		'omnichannel/contacts.unblock',
		{
			summary: 'Unblock Omnichannel Contact',
			tags: ['Omnichannel Contacts'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto"></div>

Use this endpoint to unblock an Omnichannel on a specific channel. Permission required: \`unblock-livechat-contact\``,
			examples: {
				body: {
					'Example 1': {
						value: {
							visitor: {
								visitorId: '68f0d2c201e202fefed83672',
								source: {
									type: 'widget',
								},
							},
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: "must have required property 'visitor' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'error-contact-not-found',
							},
						},
					},
				},
			},
			authRequired: true,
			permissionsRequired: ['unblock-livechat-contact'],
			body: isBlockContactProps,
			license: ['livechat-enterprise'],
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			ensureSingleContactLicense();
			const { visitor } = this.bodyParams;
			const { user } = this;

			await changeContactBlockStatus({
				visitor,
				block: false,
			});
			logger.info({
				msg: 'Visitor unblocked',
				visitorId: visitor.visitorId,
				userId: user._id,
			});

			return API.v1.success();
		},
	);

type OmnichannelContactsEndpoints = ExtractRoutesFromAPI<typeof omnichannelContactsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends OmnichannelContactsEndpoints {}
}

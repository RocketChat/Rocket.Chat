import type { ILivechatContactVisitorAssociation } from '@rocket.chat/core-typings';
import {
	ContactVisitorAssociationSchema,
	ajv,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { changeContactBlockStatus, closeBlockedRoom, ensureSingleContactLicense } from './lib/contacts';
import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { logger } from '../../../lib/omnichannel/logger';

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

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

const omnichannelContactsEndpoints = API.v1
	.post(
		'omnichannel/contacts.block',
		{
			authRequired: true,
			permissionsRequired: ['block-livechat-contact'],
			body: isBlockContactProps,
			license: ['livechat-enterprise'],
			response: {
				200: successResponseSchema,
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
			authRequired: true,
			permissionsRequired: ['unblock-livechat-contact'],
			body: isBlockContactProps,
			license: ['livechat-enterprise'],
			response: {
				200: successResponseSchema,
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

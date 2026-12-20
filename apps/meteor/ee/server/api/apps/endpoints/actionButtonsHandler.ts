import { UIActionButtonContext } from '@rocket.chat/apps-engine/definition/ui';
import type { IUIActionButton } from '@rocket.chat/apps-engine/definition/ui';
import { ajv, validateBadRequestErrorResponse } from '@rocket.chat/rest-typings';

import { API } from '../../../../../server/api';
import type { AppsRestApi } from '../rest';

const actionButtonsResponse = ajv.compile<IUIActionButton[]>({
	type: 'array',
	items: {
		type: 'object',
		properties: {
			appId: { type: 'string' },
			actionId: { type: 'string' },
			context: { type: 'string', enum: Object.values(UIActionButtonContext) },
			labelI18n: { type: 'string' },
			variant: { type: 'string', enum: ['danger'] },
			when: { type: 'object', additionalProperties: true },
			category: { type: 'string', enum: ['default', 'ai'] },
		},
		required: ['appId', 'actionId', 'context', 'labelI18n'],
		additionalProperties: false,
	},
});

export const registerActionButtonsHandler = ({ api, _manager }: AppsRestApi) =>
	void api.get(
		'actionButtons',
		{
			summary: 'Get App Action Buttons',
			tags: ['Apps'],
			authRequired: false,
			response: {
				200: actionButtonsResponse,
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const buttons = await _manager.getUIActionButtonManager().getAllActionButtons();

			return API.v1.success(buttons);
		},
	);

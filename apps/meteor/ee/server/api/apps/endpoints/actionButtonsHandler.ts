import type { IUIActionButton } from '@rocket.chat/apps-engine/definition/ui';
import { ajv, validateBadRequestErrorResponse } from '@rocket.chat/rest-typings';

import { API } from '../../../../../server/api';
import type { AppsRestApi } from '../rest';

// The body is the bare array: it has no `success` field to validate.
const actionButtonsResponseSchema = ajv.compile<IUIActionButton[]>({
	type: 'array',
	items: { type: 'object' },
});

export const registerActionButtonsHandler = ({ api, _manager }: AppsRestApi) =>
	void api.get(
		'actionButtons',
		{
			authRequired: false,
			response: {
				200: actionButtonsResponseSchema,
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const buttons = await _manager.getUIActionButtonManager().getAllActionButtons();

			return API.v1.success(buttons);
		},
	);

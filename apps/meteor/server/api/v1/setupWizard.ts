import { ajv, validateBadRequestErrorResponse, validateForbiddenErrorResponse } from '@rocket.chat/rest-typings';

import type { SetupWizardParameters } from '../../lib/getSetupWizardParameters';
import { getSetupWizardParameters, isSetupWizardCompleted } from '../../lib/getSetupWizardParameters';
import { API } from '../api';

const setupWizardParametersResponseSchema = ajv.compile<SetupWizardParameters>({
	type: 'object',
	properties: {
		settings: { type: 'array', items: { type: 'object' } },
		serverAlreadyRegistered: { type: 'boolean' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['settings', 'serverAlreadyRegistered', 'success'],
	additionalProperties: false,
});

// Unauthenticated on purpose: it feeds the setup wizard, which runs before the first admin exists.
// That exception only holds until the wizard is completed; after that the settings it returns are no longer public.
API.v1.get(
	'setupWizard.parameters',
	{
		summary: 'Get Setup Wizard Parameters',
		tags: ['Settings'],
		description: `Returns the settings used by the setup wizard and whether the workspace is already registered with Rocket.Chat Cloud.

This endpoint does not require authentication, because the setup wizard runs before the first administrator account exists. 
If the setup wizard is completed, the endpoint returns a \`403\` response. 

This endpoint replaces the \`getSetupWizardParameters\` Realtime API method, which was removed in 9.0.0.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.9.0   | Added       |`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							settings: [
								{
									_id: 'Organization_Name',
									type: 'string',
									value: '',
									wizard: {
										step: 2,
										order: 1,
									},
								},
								{
									_id: 'Organization_Type',
									type: 'select',
									value: '',
									values: [
										{
											key: 'community',
											i18nLabel: 'Community',
										},
										{
											key: 'government',
											i18nLabel: 'Government',
										},
										{
											key: 'nonprofit',
											i18nLabel: 'Nonprofit',
										},
									],
									wizard: {
										step: 2,
										order: 0,
									},
								},
							],
							serverAlreadyRegistered: false,
							success: true,
						},
					},
				},
				403: {
					'Permission Error': {
						value: {
							success: false,
							error: 'forbidden',
						},
					},
				},
			},
		},
		authRequired: false,
		rateLimiterOptions: { intervalTimeInMS: 60000, numRequestsAllowed: 20 },
		response: {
			200: setupWizardParametersResponseSchema,
			400: validateBadRequestErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		if (isSetupWizardCompleted()) {
			return API.v1.forbidden();
		}

		return API.v1.success(await getSetupWizardParameters());
	},
);

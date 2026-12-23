import { ajvQuery } from '../Ajv.js';

export type IntegrationsGetProps = { integrationId: string; createdBy?: string };

const integrationsGetSchema = {
	type: 'object',
	properties: {
		integrationId: {
			type: 'string',
			nullable: false,
			description: 'The integration ID.',
		},
		createdBy: {
			type: 'string',
			nullable: true,
			description: 'The user ID who created the integration.',
		},
	},
	required: ['integrationId'],
};

export const isIntegrationsGetProps = ajvQuery.compile<IntegrationsGetProps>(integrationsGetSchema);

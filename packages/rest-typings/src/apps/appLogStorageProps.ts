import type { AppLogStoragePolicy } from '@rocket.chat/core-typings';

import { ajv } from '../v1/Ajv';

export type AppLogStorage = {
	/** Which of the app's log entries the server stores, as the workspace admin chose. */
	policy: AppLogStoragePolicy;
};

export type AppLogStoragePolicyProps = AppLogStorage;

const AppLogStoragePolicyPropsSchema = {
	type: 'object',
	properties: {
		policy: { type: 'string', enum: ['all', 'errors', 'none'] },
	},
	required: ['policy'],
	additionalProperties: false,
};

export const isAppLogStoragePolicyProps = ajv.compile<AppLogStoragePolicyProps>(AppLogStoragePolicyPropsSchema);

import type { JSONSchemaType } from 'ajv';

import { ajvQuery } from '../Ajv.js';

export type VideoConfInfoProps = { callId: string };

const videoConfInfoPropsSchema: JSONSchemaType<VideoConfInfoProps> = {
	type: 'object',
	properties: {
		callId: {
			type: 'string',
			nullable: false,
			description: 'Enter the call ID.',
		},
	},
	required: ['callId'],
	additionalProperties: false,
};

export const isVideoConfInfoProps = ajvQuery.compile(videoConfInfoPropsSchema);

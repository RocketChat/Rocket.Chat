import type { JSONSchemaType } from 'ajv';

import { ajv } from '../Ajv';

export type VideoConfSchedulingParticipantsProps = {
	/** Of the person booking; nothing is answered to someone who may not book. */
	email: string;
	invitees: string[];
};

const videoConfSchedulingParticipantsPropsSchema: JSONSchemaType<VideoConfSchedulingParticipantsProps> = {
	type: 'object',
	properties: {
		email: {
			type: 'string',
			minLength: 1,
		},
		invitees: {
			type: 'array',
			items: {
				type: 'string',
				minLength: 1,
			},
		},
	},
	required: ['email', 'invitees'],
	additionalProperties: false,
};

export const isVideoConfSchedulingParticipantsProps = ajv.compile(videoConfSchedulingParticipantsPropsSchema);

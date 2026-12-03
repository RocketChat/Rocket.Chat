import type { JSONSchemaType } from 'ajv';

import { ajv } from '../Ajv';

export type VideoConfScheduleProps = {
	/** Of the person booking, who becomes the host of every conference started from the booking. */
	email: string;
	invitees: string[];
	/** Invitees who host alongside the person booking; anyone listed here counts as invited too. */
	hosts: string[];
	/** One of the profiles `scheduling-options` offered this person. */
	profile: string;
	title?: string;
};

const videoConfSchedulePropsSchema: JSONSchemaType<VideoConfScheduleProps> = {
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
		hosts: {
			type: 'array',
			items: {
				type: 'string',
				minLength: 1,
			},
		},
		profile: {
			type: 'string',
			minLength: 1,
		},
		title: {
			type: 'string',
			nullable: true,
		},
	},
	required: ['email', 'invitees', 'hosts', 'profile'],
	additionalProperties: false,
};

export const isVideoConfScheduleProps = ajv.compile(videoConfSchedulePropsSchema);

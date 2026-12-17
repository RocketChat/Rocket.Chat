import type { JSONSchemaType } from 'ajv';

import { ajv } from '../Ajv';

export type VideoConfRoomStartProps = {
	conferenceRoomId: string;
	/** Whether the caller wants the room's members rung, where the room rings them at all. */
	allowRinging?: boolean;
};

const videoConfRoomStartPropsSchema: JSONSchemaType<VideoConfRoomStartProps> = {
	type: 'object',
	properties: {
		conferenceRoomId: {
			type: 'string',
			nullable: false,
		},
		allowRinging: {
			type: 'boolean',
			nullable: true,
		},
	},
	required: ['conferenceRoomId'],
	additionalProperties: false,
};

export const isVideoConfRoomStartProps = ajv.compile(videoConfRoomStartPropsSchema);

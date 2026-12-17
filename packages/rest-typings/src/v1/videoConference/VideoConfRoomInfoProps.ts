import type { JSONSchemaType } from 'ajv';

import { ajvQuery } from '../Ajv';

export type VideoConfRoomInfoProps = {
	/** The link's address. */
	url: string;
};

const videoConfRoomInfoPropsSchema: JSONSchemaType<VideoConfRoomInfoProps> = {
	type: 'object',
	properties: {
		url: {
			type: 'string',
			nullable: false,
			minLength: 1,
		},
	},
	required: ['url'],
	additionalProperties: false,
};

export const isVideoConfRoomInfoProps = ajvQuery.compile(videoConfRoomInfoPropsSchema);

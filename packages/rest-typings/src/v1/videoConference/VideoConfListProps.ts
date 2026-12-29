import type { JSONSchemaType } from 'ajv';

import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';

export type VideoConfListProps = {
	roomId: string;
	count?: number;
	offset?: number;
};

const videoConfListPropsSchema: JSONSchemaType<VideoConfListProps> = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
			nullable: false,
			description:
				'Enter the room ID for which you want to view the list of video conferences. Make sure that you have access to the room.',
		},
		...paginationQueryProperties,
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isVideoConfListProps = ajvQuery.compile(videoConfListPropsSchema);

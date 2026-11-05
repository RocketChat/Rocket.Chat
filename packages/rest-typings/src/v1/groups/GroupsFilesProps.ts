import type { PaginatedRequest } from '../../helpers/PaginatedRequest.js';
import { ajvQuery } from '../Ajv.js';
import { paginationQueryProperties } from '../pagination.js';
import type { GroupsBaseProps } from './BaseProps.js';

export type GroupsFilesProps = PaginatedRequest<GroupsBaseProps> & {
	name?: string;
	typeGroup?: string;
	onlyConfirmed?: boolean;
};

const GroupsFilesPropsSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
			nullable: true,
			description: 'The room ID. It is required if the `roomName` is not provided.',
		},
		roomName: {
			type: 'string',
			nullable: true,
			description: 'The room name.  It is required if the `roomId` is not provided.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		name: {
			type: 'string',
			nullable: true,
			description: 'The name of the file to search for.',
		},
		typeGroup: {
			type: 'string',
			nullable: true,
			description: `Filter results by the type of file. Available options:
- \`all\`: Return all file types.
- \`image\`: Filter by image files.
- \`video\`: Filter by video files.
- \`audio\`: Filter by audio files.
- \`text\`: Filter by text documents.
- \`application\`: Filter by other file types.`,
		},
		onlyConfirmed: {
			type: 'boolean',
			description: 'When truthy, only returns confirmed files, leaving out files that still have an expiration date.',
		},
	},
	oneOf: [
		{ type: 'object', required: ['roomId'] },
		{ type: 'object', required: ['roomName'] },
	],
	required: [],
	additionalProperties: true, // keep additional properties for backwards compatibility, otherwise this would be a breaking change
};

export const isGroupsFilesProps = ajvQuery.compile<GroupsFilesProps>(GroupsFilesPropsSchema);

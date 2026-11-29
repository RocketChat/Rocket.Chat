import type { PaginatedRequest } from '../../helpers/PaginatedRequest';
import { ajvQuery } from '../Ajv';
import { paginationQueryProperties } from '../pagination';

export type DmFileProps = PaginatedRequest<
	({ roomId: string; username?: string } | { roomId?: string; username: string }) & {
		name?: string;
		typeGroup?: string;
		onlyConfirmed?: boolean;
	}
>;

const dmFilesListPropsSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
			nullable: true,
			description: 'The direct message room id. Send this or `username`.',
		},
		username: {
			type: 'string',
			nullable: true,
			description:
				'The username of the other user in the direct message. Send this or `roomId`. If the caller has no direct message with this user yet, the server creates it.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'A JSON-encoded object that maps file fields to 1 (ascending) or -1 (descending), for example `{"uploadedAt":-1}`. The default is `{"name":1}`.',
		},
		name: {
			type: 'string',
			nullable: true,
			description:
				'Keeps only the files whose name contains this text. The match is literal, so characters such as `.` and `*` have no special meaning, and it ignores case.',
		},
		typeGroup: {
			type: 'string',
			nullable: true,
			description: 'Keeps only the files whose MIME type has this first part, such as `image`, `video`, `audio` or `application`.',
		},
		onlyConfirmed: {
			type: 'boolean',
			description: '`true` leaves out the uploads that are not confirmed yet and still have an expiry date.',
		},
	},
	oneOf: [
		{ type: 'object', required: ['roomId'] },
		{ type: 'object', required: ['username'] },
	],
	required: [],
	additionalProperties: false,
};

export const isDmFileProps = ajvQuery.compile<DmFileProps>(dmFilesListPropsSchema);

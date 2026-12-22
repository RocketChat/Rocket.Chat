import { ajvQuery } from '../Ajv';

export type ChannelsModeratorsProps =
	| { roomId: string; userId?: string; username?: string; user?: string }
	| { roomName: string; userId?: string; username?: string; user?: string };

const channelsModeratorsPropsSchema = {
	oneOf: [
		{
			type: 'object',
			properties: {
				roomId: { type: 'string', description: 'The room ID. It is required if the `roomName` is not provided.' },
				userId: {
					type: 'string',
					nullable: true,
					description: 'Accepted for compatibility; not used by this endpoint.',
				},
				username: {
					type: 'string',
					nullable: true,
					description: 'Accepted for compatibility; not used by this endpoint.',
				},
				user: {
					type: 'string',
					nullable: true,
					description: 'Accepted for compatibility; not used by this endpoint.',
				},
			},
			required: ['roomId'],

			additionalProperties: false,
		},
		{
			type: 'object',
			properties: {
				roomName: { type: 'string', description: 'The room name.  It is required if the `roomId` is not provided.' },
				userId: {
					type: 'string',
					nullable: true,
					description: 'Accepted for compatibility; not used by this endpoint.',
				},
				username: {
					type: 'string',
					nullable: true,
					description: 'Accepted for compatibility; not used by this endpoint.',
				},
				user: {
					type: 'string',
					nullable: true,
					description: 'Accepted for compatibility; not used by this endpoint.',
				},
			},
			required: ['roomName'],

			additionalProperties: false,
		},
	],
};

export const isChannelsModeratorsProps = ajvQuery.compile<ChannelsModeratorsProps>(channelsModeratorsPropsSchema);

import { ajvQuery } from '../Ajv.js';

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
					description:
						'The ID of the user whose role changes. One of `userId`, `username` or `user` is required to change it. Not used by `channels.moderators`.',
				},
				username: {
					type: 'string',
					nullable: true,
					description:
						'The username of the user whose role changes. One of `userId`, `username` or `user` is required to change it. Not used by `channels.moderators`.',
				},
				user: {
					type: 'string',
					nullable: true,
					description:
						'The username of the user whose role changes, as an alternative to `username`. One of `userId`, `username` or `user` is required to change it. Not used by `channels.moderators`.',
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
					description:
						'The ID of the user whose role changes. One of `userId`, `username` or `user` is required to change it. Not used by `channels.moderators`.',
				},
				username: {
					type: 'string',
					nullable: true,
					description:
						'The username of the user whose role changes. One of `userId`, `username` or `user` is required to change it. Not used by `channels.moderators`.',
				},
				user: {
					type: 'string',
					nullable: true,
					description:
						'The username of the user whose role changes, as an alternative to `username`. One of `userId`, `username` or `user` is required to change it. Not used by `channels.moderators`.',
				},
			},
			required: ['roomName'],

			additionalProperties: false,
		},
	],
};

export const isChannelsModeratorsProps = ajvQuery.compile<ChannelsModeratorsProps>(channelsModeratorsPropsSchema);

import { ajv } from '../Ajv';

export type GroupsBaseProps = { roomId: string; roomName?: string } | { roomId?: string; roomName: string };

export const withGroupBaseProperties = (properties: Record<string, any> = {}, required: string[] = []) => ({
	oneOf: [
		{
			type: 'object',
			properties: {
				roomId: {
					type: 'string',
					description: 'The ID of the private group. Send `roomId` or `roomName`, not both.',
				},
				...properties,
			},
			required: ['roomId'].concat(required),
			additionalProperties: false,
		},
		{
			type: 'object',
			properties: {
				roomName: {
					type: 'string',
					description: 'The name of the private group. Send `roomId` or `roomName`, not both.',
				},
				...properties,
			},
			required: ['roomName'].concat(required),
			additionalProperties: false,
		},
	],
});

export type BaseProps = GroupsBaseProps;
export const baseSchema = withGroupBaseProperties();
export const withBaseProps = ajv.compile<BaseProps>(baseSchema);

export type WithUserId = GroupsBaseProps &
	(
		| { userId: string; username?: string; user?: string; userIds?: string[]; usernames?: string[] }
		| { userId?: string; username: string; user?: string; userIds?: string[]; usernames?: string[] }
		| { userId?: string; username?: string; user: string; userIds?: string[]; usernames?: string[] }
		| { userId?: string; username?: string; user?: string; userIds: string[]; usernames?: string[] }
		| { userId?: string; username?: string; user?: string; userIds?: string[]; usernames: string[] }
	);
export const withUserIdSchema = withGroupBaseProperties(
	{
		userId: { type: 'string', nullable: true },
		username: { type: 'string', nullable: true },
		user: { type: 'string', nullable: true },
		userIds: { type: 'array', items: { type: 'string' }, nullable: true },
		usernames: { type: 'array', items: { type: 'string' }, nullable: true },
	},
	[],
);
export const withUserIdProps = ajv.compile<WithUserId>(withUserIdSchema);

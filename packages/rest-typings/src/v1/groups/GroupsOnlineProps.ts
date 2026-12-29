import { ajvQuery } from '../Ajv.js';

export type GroupsOnlineProps = { _id: string };

const groupsOnlinePropsSchema = {
	type: 'object',
	properties: {
		_id: {
			type: 'string',
			description: `Enter the group's ID. You can find list of groups IDs using any of the following endpoints:
* <a href='https://docs.rocket.chat/apidocs/get-list-of-user-groups' target='_blank'>Get List of User Groups</a>: This endpoint returns all private channels in the workspace, if you have the required permissions to view them.
* <a href='https://docs.rocket.chat/apidocs/get-groups' target='_blank'>Get Groups</a>: This endpoint returns the private channels that you are a member of.`,
		},
	},
	required: ['_id'],
	additionalProperties: false,
};

export const isGroupsOnlineProps = ajvQuery.compile<GroupsOnlineProps>(groupsOnlinePropsSchema);

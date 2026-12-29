import { ajvQuery } from '../Ajv';

export type ChannelsOnlineProps = { _id: string };
const channelsOnlyPropsSchema = {
	type: 'object',
	properties: {
		_id: {
			type: 'string',
			description: "The channel's id.",
		},
	},
	required: ['_id'],
	additionalProperties: false,
};
export const isChannelsOnlineProps = ajvQuery.compile<ChannelsOnlineProps>(channelsOnlyPropsSchema);

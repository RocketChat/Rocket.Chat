import type { StoryObj, Meta } from '@storybook/react';
import { action } from 'storybook/actions';

import { appRoot } from '../../../../../stories/appRoot';
import { contextualbarDecorator, roomDecorator } from '../../../../../stories/decorators';
import AddUsers from './AddUsers';

const ROOM_ID = 'room-id';

export default {
	component: AddUsers,
	parameters: {
		layout: 'fullscreen',
		...appRoot((root) =>
			root.withJohnDoe().withEndpoint('GET', '/v1/users.autocomplete', () => ({
				items: [],
				success: true,
			})),
		),
	},
	decorators: [contextualbarDecorator, roomDecorator({ roomOverrides: { _id: ROOM_ID, t: 'c', name: 'general' } })],
	args: {
		rid: ROOM_ID,
		onClickBack: action('onClickBack'),
		reload: action('reload'),
	},
} satisfies Meta<typeof AddUsers>;

export const Default: StoryObj<typeof AddUsers> = {
	name: 'AddUsers',
};

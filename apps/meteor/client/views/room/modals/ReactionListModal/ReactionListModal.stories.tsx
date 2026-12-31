import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryFn } from '@storybook/react';
import { action } from 'storybook/actions';

import ReactionListModal from '.';

export default {
	component: ReactionListModal,
	decorators: [mockAppRoot().withSetting('UI_Use_Real_Name', false).buildStoryDecorator()],
	parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof ReactionListModal>;

export const Default: StoryFn<typeof ReactionListModal> = () => (
	<ReactionListModal
		onClose={action('close')}
		reactions={{
			':thumbsup:': { usernames: ['john.doe', 'jane.smith', 'alice.johnson', 'bob.brown', 'carol.white', 'dave.green', 'erin.black'] },
			':tada:': { usernames: ['jane.smith'] },
			':eyes:': { usernames: ['alice.johnson', 'bob.brown'] },
		}}
	/>
);

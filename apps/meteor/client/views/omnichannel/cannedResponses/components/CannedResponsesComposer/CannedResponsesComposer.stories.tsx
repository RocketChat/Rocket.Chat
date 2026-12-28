import type { StoryObj, Meta } from '@storybook/react';
import { userEvent, within } from 'storybook/test';

import { emojiPickerDecorator } from '../../../../../stories/decorators';
import CannedResponsesComposer from './CannedResponsesComposer';

export default {
	component: CannedResponsesComposer,
	decorators: [emojiPickerDecorator],
} satisfies Meta<typeof CannedResponsesComposer>;

export const Default: StoryObj<typeof CannedResponsesComposer> = {
	name: 'CannedResponsesComposer',
};

export const PlaceholderMenuOpen: StoryObj<typeof CannedResponsesComposer> = {
	play: async ({ canvasElement }) => {
		await userEvent.click(await within(canvasElement).findByRole('button', { name: /insert.?placeholder/i }));
	},
};

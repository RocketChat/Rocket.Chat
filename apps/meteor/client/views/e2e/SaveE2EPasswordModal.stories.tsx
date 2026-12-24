import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryFn } from '@storybook/react';
import { action } from 'storybook/actions';

import SaveE2EPasswordModal from './SaveE2EPasswordModal';

export default {
	component: SaveE2EPasswordModal,
	decorators: [mockAppRoot().buildStoryDecorator()],
	parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof SaveE2EPasswordModal>;

export const Default: StoryFn<typeof SaveE2EPasswordModal> = () => (
	<SaveE2EPasswordModal
		randomPassword='mosaic river lantern quiet'
		onClose={action('close')}
		onCancel={action('cancel')}
		onConfirm={action('confirm')}
	/>
);

import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryFn } from '@storybook/react';
import { action } from 'storybook/actions';
import { userEvent, within } from 'storybook/test';

import DisableE2EEModal from './DisableE2EEModal';
import EnableE2EEModal from './EnableE2EEModal';
import ResetKeysE2EEModal from './ResetKeysE2EEModal';

export default {
	decorators: [mockAppRoot().buildStoryDecorator()],
	parameters: { layout: 'fullscreen' },
} satisfies Meta;

export const Enable: StoryFn = () => <EnableE2EEModal roomType='channel' onConfirm={action('confirm')} onClose={action('close')} />;

export const Disable: StoryFn = () => (
	<DisableE2EEModal
		roomType='channel'
		canResetRoomKey={false}
		onConfirm={action('confirm')}
		onCancel={action('cancel')}
		onResetRoomKey={action('reset')}
	/>
);

export const DisableWithResetKeys: StoryFn = () => (
	<DisableE2EEModal
		roomType='channel'
		canResetRoomKey
		onConfirm={action('confirm')}
		onCancel={action('cancel')}
		onResetRoomKey={action('reset')}
	/>
);
DisableWithResetKeys.play = async ({ canvasElement }) => {
	const dialog = within(canvasElement.ownerDocument.body);
	await userEvent.click(await dialog.findByRole('button', { name: /E2E_reset_encryption_keys|Reset encryption keys/i }));
};

export const ResetKeys: StoryFn = () => <ResetKeysE2EEModal roomType='channel' roomId='room-id' onCancel={action('cancel')} />;

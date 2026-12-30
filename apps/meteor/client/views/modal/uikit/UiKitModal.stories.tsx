import type * as UiKit from '@rocket.chat/ui-kit';
import type { Meta, StoryObj } from '@storybook/react';

import { modalRootDecorator } from '../../../stories/decorators';
import UiKitModal from './UiKitModal';

const plainText = (text: string) => ({ type: 'plain_text', text }) as const;

const textInput = (label: string, actionId: string, initialValue?: string, multiline = false): UiKit.InputBlock => ({
	type: 'input',
	appId: 'app',
	blockId: `${actionId}-block`,
	label: plainText(label),
	element: {
		type: 'plain_text_input',
		appId: 'app',
		blockId: `${actionId}-block`,
		actionId,
		multiline,
		...(initialValue !== undefined && { initialValue }),
	},
});

const view = (overrides: Partial<UiKit.ModalView> = {}): UiKit.ModalView => ({
	id: 'view-id',
	appId: 'app',
	title: plainText('Create a ticket'),
	submit: { type: 'button', appId: 'app', blockId: 'submit', actionId: 'submit', text: plainText('Create') },
	close: { type: 'button', appId: 'app', blockId: 'close', actionId: 'close', text: plainText('Cancel') },
	blocks: [
		{ type: 'section', appId: 'app', blockId: 'intro', text: { type: 'mrkdwn', text: 'The ticket is created in the *Support* project.' } },
		textInput('Title', 'title', 'Login fails on mobile'),
		textInput('Description', 'description', undefined, true),
		{
			type: 'input',
			appId: 'app',
			blockId: 'priority-block',
			label: plainText('Priority'),
			element: {
				type: 'static_select',
				appId: 'app',
				blockId: 'priority-block',
				actionId: 'priority',
				placeholder: plainText('Pick a priority'),
				options: [
					{ text: plainText('Low'), value: 'low' },
					{ text: plainText('High'), value: 'high' },
				],
				initialOption: { text: plainText('High'), value: 'high' },
			},
		},
	],
	...overrides,
});

export default {
	tags: ['visual-regression'],
	component: UiKitModal,
	parameters: {
		layout: 'fullscreen',
	},
	decorators: [modalRootDecorator],
} satisfies Meta<typeof UiKitModal>;

type Story = StoryObj<typeof UiKitModal>;

export const Default: Story = {
	args: {
		initialView: view(),
	},
};

export const DestructiveSubmit: Story = {
	args: {
		initialView: view({
			title: plainText('Delete the ticket'),
			submit: { type: 'button', appId: 'app', blockId: 'submit', actionId: 'submit', style: 'danger', text: plainText('Delete') },
			blocks: [{ type: 'section', appId: 'app', blockId: 'warning', text: { type: 'mrkdwn', text: 'This cannot be undone.' } }],
		}),
	},
};

import type { Meta, StoryObj } from '@storybook/react';

import MessageDelivery from './MessageDelivery';

const action = () => undefined;

/** The state of a message that has not been sent. */
const meta = {
	component: MessageDelivery,
	parameters: { layout: 'padded' },
} satisfies Meta<typeof MessageDelivery>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Waiting: Story = {
	args: {
		delivery: {
			status: 'sending',
			notice: 'Federation_Matrix_Send_waiting_devices',
			actions: [{ label: 'Cancel', onClick: action }],
		},
	},
};

export const Failed: Story = {
	args: {
		delivery: {
			status: 'failed',
			notice: 'Federation_Matrix_Send_failed',
			actions: [
				{ label: 'Retry', onClick: action },
				{ label: 'Dismiss', onClick: action },
			],
		},
	},
};

export const Review: Story = {
	args: {
		delivery: {
			status: 'review',
			notice: 'Federation_Matrix_Outbox_current_recipients',
			details: ['@alice:example.org', '@bob:example.org'],
			actions: [
				{ label: 'Cancel', onClick: action },
				{ label: 'Federation_Matrix_Outbox_send_new', primary: true, onClick: action },
			],
		},
	},
};

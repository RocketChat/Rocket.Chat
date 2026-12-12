import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import AppLogStorageField from './AppLogStorageField';

export default {
	component: AppLogStorageField,
	args: {
		policy: 'all',
		onChange: action('onChange'),
	},
	decorators: [mockAppRoot().buildStoryDecorator()],
} satisfies Meta<typeof AppLogStorageField>;

type Story = StoryObj<typeof AppLogStorageField>;

export const All: Story = {};

export const ErrorsOnly: Story = {
	args: { policy: 'errors' },
};

export const None: Story = {
	args: { policy: 'none' },
};

export const Updating: Story = {
	args: { disabled: true },
};

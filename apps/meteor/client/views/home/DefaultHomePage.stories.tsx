import type { Meta, StoryObj } from '@storybook/react';

import { appRoot } from '../../stories/appRoot';
import { reactRootDecorator } from '../../stories/decorators';
import { withWorkspace } from '../../stories/fixtures/workspace';
import DefaultHomePage from './DefaultHomePage';

export default {
	tags: ['visual-regression'],
	component: DefaultHomePage,
	parameters: {
		layout: 'fullscreen',
	},
	decorators: [reactRootDecorator],
} satisfies Meta<typeof DefaultHomePage>;

type Story = StoryObj<typeof DefaultHomePage>;

export const Member: Story = {
	parameters: appRoot(withWorkspace),
};

export const Administrator: Story = {
	parameters: appRoot((root) =>
		withWorkspace(root)
			.withRole('admin')
			.withPermission('view-user-administration')
			.withPermission('create-c')
			.withPermission('create-p')
			.withPermission('view-privileged-setting')
			.withPermission('edit-privileged-setting')
			.withPermission('manage-selected-settings'),
	),
};

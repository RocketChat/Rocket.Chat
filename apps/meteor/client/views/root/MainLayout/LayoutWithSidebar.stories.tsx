import { Page, PageContent, PageHeader } from '@rocket.chat/ui-client';
import type { Meta, StoryObj } from '@storybook/react';

import { appRoot } from '../../../stories/appRoot';
import { layoutDecorator, reactRootDecorator } from '../../../stories/decorators';
import { withFeaturePreviews, withWorkspace } from '../../../stories/fixtures/workspace';
import LayoutWithSidebar from './LayoutWithSidebar';

export default {
	tags: ['visual-regression'],
	component: LayoutWithSidebar,
	parameters: {
		layout: 'fullscreen',
		...appRoot(withWorkspace),
	},
	decorators: [reactRootDecorator],
	args: {
		children: (
			<Page>
				<PageHeader title='Home' />
				<PageContent />
			</Page>
		),
	},
} satisfies Meta<typeof LayoutWithSidebar>;

type Story = StoryObj<typeof LayoutWithSidebar>;

export const Default: Story = {};

export const SecondarySidebar: Story = {
	parameters: appRoot((root) => withFeaturePreviews('secondarySidebar')(withWorkspace(root))),
};

export const SidebarRail: Story = {
	parameters: appRoot((root) => withFeaturePreviews('sidebarRail')(withWorkspace(root))),
};

export const Embedded: Story = {
	decorators: [layoutDecorator({ isEmbedded: true })],
};

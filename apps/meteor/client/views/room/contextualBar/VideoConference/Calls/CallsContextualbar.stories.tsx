import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import ConferenceLinkList from '../ConferenceLinks/ConferenceLinkList';
import VideoConfList from '../VideoConfList/VideoConfList';
import CallsContextualbar from './CallsContextualbar';

const linksTab = (
	<ConferenceLinkList
		links={[
			{ _id: 'standup', title: 'Daily standup', url: 'daily-standup', ongoing: true },
			{ _id: 'weekly', title: 'Weekly sync', url: 'weekly-sync', ongoing: false },
		]}
		loading={false}
		canManage
		canCreate
		onOpen={action('onOpen')}
		onCopy={action('onCopy')}
		onEdit={action('onEdit')}
		onDelete={action('onDelete')}
		onCreate={action('onCreate')}
	/>
);

const historyTab = (
	<VideoConfList total={0} videoConfs={[]} loading={false} reload={action('reload')} loadMoreItems={action('loadMoreItems')} />
);

const meta = {
	component: CallsContextualbar,
	parameters: {
		layout: 'fullscreen',
	},
	decorators: [
		(Story) => (
			<div style={{ display: 'flex', height: '100vh' }}>
				<Story />
			</div>
		),
	],
	args: {
		tabs: ['links', 'history'],
		selectedTab: 'links',
		onSelectTab: action('onSelectTab'),
		onClose: action('onClose'),
		children: linksTab,
	},
} satisfies Meta<typeof CallsContextualbar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const LinksTab: Story = {};

export const HistoryTab: Story = {
	args: { selectedTab: 'history', children: historyTab },
};

/** A provider that runs calls outside Rocket.Chat leaves the history alone, with no tabs to choose from. */
export const HistoryOnly: Story = {
	args: { tabs: ['history'], selectedTab: 'history', children: historyTab },
};

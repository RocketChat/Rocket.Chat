import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { action } from 'storybook/actions';

import { IconButton, TextInput, Icon, Box, Tag } from '../../index.js';
import { GenericNoAvatarItem, MenuTemplate } from './helpers.js';
import {
	Sidebar,
	SidebarAccordion,
	SidebarAccordionItem,
	SidebarBanner,
	SidebarBannerLink,
	SidebarCollapseGroup,
	SidebarFooterContent,
	SidebarLink,
	SidebarItemBadge,
	SidebarMedia,
	SidebarMediaTitle,
	SidebarMediaController,
	SidebarSection,
	SidebarFooter,
} from './index.js';
import { SidebarCollapseGroupMenu } from './SidebarCollapseGroupMenu.js';
import { CondensedItems as Condensed } from './SidebarItem/SidebarItem.stories.js';

export default {
	title: 'Navigation/Sidebar',
	component: Sidebar,
	parameters: {
		docs: {
			description: {
				component:
					'The room-list sidebar — rows for rooms (channels/teams/discussions/DMs) grouped into collapsible categories.\n\n' +
					'**Rules**\n' +
					'- Build a room list from sidebar items grouped under collapsible categories.\n' +
					'- Use the unread status to highlight rooms with new activity; use badges for counts.',
			},
		},
	},
	argTypes: {
		children: {
			control: false,
			description: 'Content of the sidebar.',
		},
	},
} satisfies Meta<typeof Sidebar>;

type Story = StoryObj<typeof Sidebar>;

export const Default: Story = {
	render: (args) => (
		<Box height='90vh' width='x280'>
			<Sidebar {...args}>
				<SidebarBanner
					title='You’ve reached the limit active contacts this month'
					addon={<Icon name='warning' color='danger' size='x24' />}
				>
					<SidebarBannerLink href='#'>Learn more</SidebarBannerLink>
				</SidebarBanner>
				<SidebarSection>
					<TextInput endAddon={<Icon name='magnifier' size='x20' />} small placeholder='Search' />
					<IconButton icon='sort' title='Sort' size='medium' />
				</SidebarSection>
				<SidebarAccordion>
					<SidebarAccordionItem
						title='Omnichannel'
						badge={
							<SidebarItemBadge title='25 unred messages' variant='primary'>
								25
							</SidebarItemBadge>
						}
						defaultExpanded
					>
						<SidebarLink
							icon='arrow-down-box'
							href='#'
							selected
							badge={
								<SidebarItemBadge title='12 unread messages' variant='primary'>
									12
								</SidebarItemBadge>
							}
							menu={<MenuTemplate />}
						>
							All
						</SidebarLink>
						<SidebarLink
							icon='user'
							href='#'
							badge={<SidebarItemBadge title='10 unread messages'>10</SidebarItemBadge>}
							menu={<MenuTemplate />}
						>
							Assigned to me
						</SidebarLink>
						<SidebarLink
							icon='queue'
							href='#'
							badge={
								<SidebarItemBadge title='3 unread messages' variant='danger'>
									3
								</SidebarItemBadge>
							}
							menu={<MenuTemplate />}
						>
							Unassigned
						</SidebarLink>
						<SidebarLink icon='pause' href='#' menu={<MenuTemplate />}>
							On hold
						</SidebarLink>
					</SidebarAccordionItem>
					<SidebarAccordionItem
						title='Team chat'
						defaultExpanded={true}
						badge={
							<SidebarItemBadge title='99+ unread messages' variant='danger'>
								99+
							</SidebarItemBadge>
						}
					>
						<SidebarCollapseGroup
							title='Favorites'
							defaultExpanded
							badge={
								<SidebarItemBadge title='99+ unread messages' variant='danger'>
									99+
								</SidebarItemBadge>
							}
							menu={
								<SidebarCollapseGroupMenu>
									<MenuTemplate />
								</SidebarCollapseGroupMenu>
							}
						>
							{Array.from({ length: 4 }).map((_, i) => (
								<GenericNoAvatarItem key={i} i={i} />
							))}
						</SidebarCollapseGroup>
						<SidebarCollapseGroup
							title='Teams'
							defaultExpanded
							badge={
								<SidebarItemBadge title='99+ unread messages' variant='danger'>
									99+
								</SidebarItemBadge>
							}
							menu={
								<SidebarCollapseGroupMenu>
									<MenuTemplate />
								</SidebarCollapseGroupMenu>
							}
						>
							<Condensed />
						</SidebarCollapseGroup>
						<SidebarCollapseGroup
							title='Discussions'
							defaultExpanded
							badge={
								<SidebarItemBadge title='99+ unread messages' variant='danger'>
									99+
								</SidebarItemBadge>
							}
							menu={
								<SidebarCollapseGroupMenu>
									<MenuTemplate />
								</SidebarCollapseGroupMenu>
							}
						>
							<Condensed />
						</SidebarCollapseGroup>
					</SidebarAccordionItem>
				</SidebarAccordion>
				<SidebarMedia>
					<SidebarMediaTitle>3 calls in queue</SidebarMediaTitle>
					<SidebarMediaController label='Call'>
						<IconButton icon='user-arrow-right' size='small' aria-label='user-forward' />
						<IconButton icon='mic' size='small' aria-label='mic' />
						<IconButton icon='pause-unfilled' size='small' aria-label='pause' />
					</SidebarMediaController>
					{/* <GenericCallItem is='div' /> */}
				</SidebarMedia>
				<SidebarFooter>
					<SidebarFooterContent>Powered by Rocket.Chat</SidebarFooterContent>
					<SidebarFooterContent>
						<Box is='span' color='titles-labels'>
							Free edition
						</Box>
					</SidebarFooterContent>
				</SidebarFooter>
			</Sidebar>
		</Box>
	),
};

const FilteredGroup = () => {
	const [filtered, setFiltered] = useState(true);

	return (
		<SidebarCollapseGroup
			title='Channels'
			defaultExpanded
			actions={
				<Tag
					is='button'
					pill
					variant={filtered ? 'secondary-info' : 'secondary'}
					icon={<Icon name='clock' size='x12' />}
					aria-label='Filter: Last 7 days'
					aria-pressed={filtered}
					onPress={() => setFiltered((value) => !value)}
				>
					7 days
				</Tag>
			}
			menu={
				<SidebarCollapseGroupMenu>
					<MenuTemplate />
				</SidebarCollapseGroupMenu>
			}
		>
			{Array.from({ length: filtered ? 2 : 4 }).map((_, i) => (
				<GenericNoAvatarItem key={i} i={i} />
			))}
		</SidebarCollapseGroup>
	);
};

export const CollapseGroupWithActions: Story = {
	render: () => (
		<Box maxWidth='x300'>
			<Sidebar>
				<FilteredGroup />
			</Sidebar>
		</Box>
	),
	parameters: {
		docs: {
			description: {
				story:
					'`actions` puts controls right after the group title, outside the button that collapses the group, such as a filter the user toggles. The menu keeps to the end of the header.',
			},
		},
	},
};

const ControlledCollapseGroup = () => {
	const [expanded, setExpanded] = useState(true);

	return (
		<SidebarCollapseGroup
			title='Favorites'
			expanded={expanded}
			onToggle={(next) => {
				action('toggle')(next);
				setExpanded(next);
			}}
		>
			{Array.from({ length: 4 }).map((_, i) => (
				<GenericNoAvatarItem key={i} i={i} />
			))}
		</SidebarCollapseGroup>
	);
};

export const Controlled: Story = {
	render: () => (
		<Box width='x280'>
			<Sidebar>
				<ControlledCollapseGroup />
			</Sidebar>
		</Box>
	),
};

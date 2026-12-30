import type { RoomToolboxActionConfig } from '@rocket.chat/ui-contexts';
import { RoomToolboxContext } from '@rocket.chat/ui-contexts';
import type { Decorator } from '@storybook/react';
import { action } from 'storybook/actions';

const allGroups: RoomToolboxActionConfig['groups'] = ['channel', 'group', 'direct', 'direct_multiple', 'team'];

/** The room actions a member sees by default, in the order the app registers them. */
export const roomToolboxActions: RoomToolboxActionConfig[] = [
	{ id: 'start-video-call', title: 'Video_call', icon: 'video', featured: true, order: 1, groups: allGroups },
	{ id: 'channel-settings', title: 'Room_Info', icon: 'info-circled', order: 1, groups: ['channel', 'group'] },
	{ id: 'thread', title: 'Threads', icon: 'thread', order: 2, groups: allGroups },
	{ id: 'discussions', title: 'Discussions', icon: 'discussion', order: 3, groups: allGroups },
	{ id: 'rocket-search', title: 'Search_Messages', icon: 'magnifier', order: 5, groups: allGroups },
	{ id: 'mentions', title: 'Mentions', icon: 'at', order: 6, type: 'organization', groups: ['channel', 'group', 'team'] },
	{ id: 'members-list', title: 'Members', icon: 'members', order: 7, groups: ['channel', 'group', 'team'] },
	{ id: 'uploaded-files-list', title: 'Files', icon: 'clip', order: 9, type: 'organization', groups: allGroups },
	{ id: 'pinned-messages', title: 'Pinned_Messages', icon: 'pin', order: 10, type: 'organization', groups: allGroups },
	{ id: 'starred-messages', title: 'Starred_Messages', icon: 'star', order: 11, type: 'organization', groups: allGroups },
];

/** Gives a room screen its toolbox actions, which the app registers when it opens a room. */
export const roomToolboxDecorator = (actions: RoomToolboxActionConfig[] = roomToolboxActions): Decorator => {
	const RoomToolboxDecorator: Decorator = (Story) => (
		<RoomToolboxContext.Provider value={{ actions, openTab: action('openTab'), closeTab: action('closeTab') }}>
			<Story />
		</RoomToolboxContext.Provider>
	);

	return RoomToolboxDecorator;
};

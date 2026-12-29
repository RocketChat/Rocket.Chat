import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';

import { createFakeSubscription } from '../../../tests/mocks/data';
import type { AppRootCustomizer } from '../appRoot';

const updatedAt = new Date('2026-12-01T14:00:00.000Z');

type SidebarRoom = {
	name: string;
	t?: SubscriptionWithRoom['t'];
	f?: boolean;
	unread?: number;
	userMentions?: number;
	groupMentions?: number;
	teamMain?: boolean;
	prid?: string;
};

const subscription = ({ name, t = 'c', f = false, unread = 0, userMentions = 0, groupMentions = 0, teamMain, prid }: SidebarRoom) =>
	createFakeSubscription({
		_id: `sub-${name}`,
		rid: `room-${name}`,
		name,
		fname: name,
		lowerCaseName: name,
		lowerCaseFName: name,
		t,
		f,
		open: true,
		alert: unread + userMentions + groupMentions > 0,
		unread,
		userMentions,
		groupMentions,
		tunread: [],
		tunreadUser: [],
		tunreadGroup: [],
		teamMain,
		prid,
		ts: updatedAt,
		ls: updatedAt,
		lr: updatedAt,
		_updatedAt: updatedAt,
		u: { _id: 'john.doe', username: 'john.doe', name: 'John Doe' },
		waitingResponse: undefined,
		livechatData: undefined,
		usersCount: 0,
	});

const sidebarRooms: SidebarRoom[] = [
	{ name: 'general', f: true, unread: 3 },
	{ name: 'announcements', f: true },
	{ name: 'design-system', unread: 12, groupMentions: 1 },
	{ name: 'frontend', unread: 1 },
	{ name: 'release-planning', t: 'p', userMentions: 2, unread: 2 },
	{ name: 'support-escalations', t: 'p' },
	{ name: 'random' },
	{ name: 'incident-review', t: 'p' },
	{ name: 'engineering', teamMain: true, unread: 4 },
	{ name: 'product', teamMain: true, t: 'p' },
	{ name: 'navigation-redesign', prid: 'room-design-system' },
	{ name: 'flaky-e2e-tests', prid: 'room-frontend', unread: 1 },
	{ name: 'jane.doe', t: 'd', unread: 1, userMentions: 1 },
	{ name: 'rocket.cat', t: 'd' },
	{ name: 'maria.silva', t: 'd' },
];

/** The rooms a typical member of a mid-sized workspace has in the sidebar: favorites, unreads, teams, discussions and direct messages. */
export const sidebarSubscriptions: SubscriptionWithRoom[] = sidebarRooms.map(subscription);

/** A signed-in member of a workspace with rooms in the sidebar, using the default sidebar preferences. */
export const withWorkspace: AppRootCustomizer = (root) =>
	root
		.withJohnDoe()
		.withSubscriptions(sidebarSubscriptions)
		.withSetting('Site_Name', 'Rocket.Chat')
		.withSetting('UI_Use_Real_Name', false)
		.withSetting('Discussion_enabled', true)
		.withUserPreference('sidebarViewMode', 'medium')
		.withUserPreference('sidebarDisplayAvatar', true)
		.withUserPreference('sidebarGroupByType', true)
		.withUserPreference('sidebarShowFavorites', true)
		.withUserPreference('sidebarShowUnread', true)
		.withUserPreference('sidebarSortby', 'activity');

/** Turns on feature previews for the current user. */
export const withFeaturePreviews =
	(...features: string[]): AppRootCustomizer =>
	(root) =>
		root.withSetting('Accounts_AllowFeaturePreview', true).withUserPreference(
			'featuresPreview',
			features.map((name) => ({ name, value: true })),
		);

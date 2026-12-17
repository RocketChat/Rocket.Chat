import type { RocketchatI18nKeys } from '@rocket.chat/i18n';
import type { Keys as IconName } from '@rocket.chat/icons';
import type { GenericMenuItemProps } from '@rocket.chat/ui-client';
import type { TFunction } from 'i18next';

import type { CallsTab } from '../../views/room/contextualBar/VideoConference/Calls/callsToolboxTab';

const TAB_ENTRIES = {
	links: { icon: 'link', label: 'Conference_links' },
	history: { icon: 'history', label: 'History' },
} as const satisfies Record<CallsTab, { icon: IconName; label: RocketchatI18nKeys }>;

export type BuildVideoCallMenuItemsInput = {
	/** Whether the user may start a call in the room now. */
	canStart: boolean;
	/** The tabs of the room's calls panel, each opened by an entry of its own. */
	tabs: readonly CallsTab[];
	onStart: () => void;
	onOpenTab: (tab: CallsTab) => void;
	t: TFunction;
};

/** The entries of the room header's video call menu: starting a call, then one for each tab of the room's calls panel. */
export const buildVideoCallMenuItems = ({
	canStart,
	tabs,
	onStart,
	onOpenTab,
	t,
}: BuildVideoCallMenuItemsInput): GenericMenuItemProps[] => [
	...(canStart
		? [
				{
					id: 'start-new',
					icon: 'video' as const,
					content: t('Start_new'),
					onClick: onStart,
				},
			]
		: []),
	...tabs.map((tab) => ({
		id: `calls-${tab}`,
		icon: TAB_ENTRIES[tab].icon,
		content: t(TAB_ENTRIES[tab].label),
		onClick: () => onOpenTab(tab),
	})),
];

import { Tabs, TabsItem } from '@rocket.chat/fuselage';
import type { RocketchatI18nKeys } from '@rocket.chat/i18n';
import {
	ContextualbarClose,
	ContextualbarDialog,
	ContextualbarHeader,
	ContextualbarIcon,
	ContextualbarTitle,
} from '@rocket.chat/ui-client';
import type { ReactNode } from 'react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import type { CallsTab } from './callsToolboxTab';
import CallsTabPanel from './layout/CallsTabPanel';

const TAB_LABELS = {
	links: 'Links',
	history: 'History',
} as const satisfies Record<CallsTab, RocketchatI18nKeys>;

export type CallsContextualbarProps = {
	tabs: readonly CallsTab[];
	selectedTab: CallsTab;
	onSelectTab: (tab: CallsTab) => void;
	onClose: () => void;
	/** The content of the selected tab. */
	children: ReactNode;
};

/** A room's calls panel. Its tabs show only when there is more than one to choose from. */
const CallsContextualbar = ({ tabs, selectedTab, onSelectTab, onClose, children }: CallsContextualbarProps) => {
	const { t } = useTranslation();
	const tabIds: Record<CallsTab, string> = { links: useId(), history: useId() };
	const panelId = useId();

	return (
		<ContextualbarDialog>
			<ContextualbarHeader>
				<ContextualbarIcon name='phone' />
				<ContextualbarTitle>{t('Calls')}</ContextualbarTitle>
				<ContextualbarClose onClick={onClose} />
			</ContextualbarHeader>
			{tabs.length > 1 ? (
				<>
					<Tabs>
						{tabs.map((tab) => (
							<TabsItem key={tab} id={tabIds[tab]} aria-controls={panelId} selected={tab === selectedTab} onClick={() => onSelectTab(tab)}>
								{t(TAB_LABELS[tab])}
							</TabsItem>
						))}
					</Tabs>
					<CallsTabPanel id={panelId} aria-labelledby={tabIds[selectedTab]}>
						{children}
					</CallsTabPanel>
				</>
			) : (
				children
			)}
		</ContextualbarDialog>
	);
};

export default CallsContextualbar;

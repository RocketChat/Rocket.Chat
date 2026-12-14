import { Box, SidepanelHeader, SidepanelHeaderTitle } from '@rocket.chat/fuselage';
import { GenericNoResults, useMergedRefsV2, useShortTimeAgo } from '@rocket.chat/ui-client';
import { useUserId, useUserPreference } from '@rocket.chat/ui-contexts';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import DraftRow from './DraftRow';
import DraftsListWrapper from './DraftsListWrapper';
import { useDrafts } from './useDrafts';
import RoomListRowWrapper from '../RoomList/RoomListRowWrapper';
import SidebarVirtualList from '../components/SidebarVirtualList';
import { usePreventDefault } from '../hooks/usePreventDefault';
import { useRingingCalls } from '../hooks/useRingingCalls';
import { useShortcutOpenMenu } from '../hooks/useShortcutOpenMenu';

const DraftsPanel = () => {
	const { t } = useTranslation();
	const userId = useUserId();
	const drafts = useDrafts();

	const ringingCalls = useRingingCalls();
	const formatTime = useShortTimeAgo();
	const sidebarDisplayAvatar = !!useUserPreference<boolean>('sidebarDisplayAvatar');

	const itemData = useMemo(
		() => ({
			t,
			viewMode: 'extended' as const,
			showAvatar: sidebarDisplayAvatar,
			formatTime,
			isAnonymous: !userId,
			userId,
		}),
		[formatTime, sidebarDisplayAvatar, t, userId],
	);

	const virtualGroups = useMemo(() => [{ key: 'drafts', group: null, items: drafts }], [drafts]);

	const preventDefaultRef = usePreventDefault();
	const shortcutOpenMenuRef = useShortcutOpenMenu();
	const ref = useMergedRefsV2(preventDefaultRef, shortcutOpenMenuRef);

	return (
		<>
			<SidepanelHeader>
				<SidepanelHeaderTitle role='heading' aria-level={2}>
					{t('Drafts')}
				</SidepanelHeaderTitle>
			</SidepanelHeader>
			{drafts.length === 0 && <GenericNoResults icon='pencil' title={t('No_drafts')} description={t('No_drafts_description')} />}
			{drafts.length > 0 && (
				<Box position='relative' overflow='hidden' height='full' ref={ref}>
					<SidebarVirtualList
						groups={virtualGroups}
						as={DraftsListWrapper}
						getItemKey={(draft) => draft.key}
						renderGroup={() => null}
						renderItem={(draft, _itemIndex, _group, _groupIndex, rowIndex) => (
							<RoomListRowWrapper data-index={rowIndex}>
								<DraftRow data={itemData} draft={draft} videoConfActions={ringingCalls.get(draft.room.rid)} />
							</RoomListRowWrapper>
						)}
					/>
				</Box>
			)}
		</>
	);
};

export default DraftsPanel;

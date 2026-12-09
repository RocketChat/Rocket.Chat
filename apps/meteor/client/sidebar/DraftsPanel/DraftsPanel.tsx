import { Box, SidepanelHeader, SidepanelHeaderTitle } from '@rocket.chat/fuselage';
import { GenericNoResults, useMergedRefsV2, useShortTimeAgo } from '@rocket.chat/ui-client';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import { useUserId, useUserPreference } from '@rocket.chat/ui-contexts';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import DraftsListWrapper from './DraftsListWrapper';
import { useDraftSubscriptions } from './useDraftSubscriptions';
import type { RoomListItemViewMode } from '../../components/RoomListItem/RoomListItem';
import RoomListRow from '../RoomList/RoomListRow';
import RoomListRowWrapper from '../RoomList/RoomListRowWrapper';
import SidebarVirtualList from '../components/SidebarVirtualList';
import { usePreventDefault } from '../hooks/usePreventDefault';
import { useRingingCalls } from '../hooks/useRingingCalls';
import { useShortcutOpenMenu } from '../hooks/useShortcutOpenMenu';

/** A room whose only drafts are in threads opens on the thread holding one. */
export const getDraftThreadId = ({ draft, threadDrafts }: SubscriptionWithRoom): string | undefined =>
	draft ? undefined : Object.keys(threadDrafts ?? {}).find((tmid) => threadDrafts?.[tmid]);

const DraftsPanel = () => {
	const { t } = useTranslation();
	const userId = useUserId();
	const rooms = useDraftSubscriptions();

	const ringingCalls = useRingingCalls();
	const formatTime = useShortTimeAgo();
	const sidebarViewMode = useUserPreference<RoomListItemViewMode>('sidebarViewMode') || 'extended';
	const sidebarDisplayAvatar = !!useUserPreference<boolean>('sidebarDisplayAvatar');

	const itemData = useMemo(
		() => ({
			t,
			viewMode: sidebarViewMode,
			showAvatar: sidebarDisplayAvatar,
			formatTime,
			isAnonymous: !userId,
			userId,
		}),
		[formatTime, sidebarDisplayAvatar, sidebarViewMode, t, userId],
	);

	const virtualGroups = useMemo(() => [{ key: 'drafts', group: null, items: rooms }], [rooms]);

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
			{rooms.length === 0 && <GenericNoResults icon='pencil' title={t('No_drafts')} description={t('No_drafts_description')} />}
			{rooms.length > 0 && (
				<Box position='relative' overflow='hidden' height='full' ref={ref}>
					<SidebarVirtualList
						groups={virtualGroups}
						as={DraftsListWrapper}
						getItemKey={(item) => item._id}
						renderGroup={() => null}
						renderItem={(item, _itemIndex, _group, _groupIndex, rowIndex) => (
							<RoomListRowWrapper data-index={rowIndex}>
								<RoomListRow data={itemData} item={item} tmid={getDraftThreadId(item)} videoConfActions={ringingCalls.get(item.rid)} />
							</RoomListRowWrapper>
						)}
					/>
				</Box>
			)}
		</>
	);
};

export default DraftsPanel;

import { Box, IconButton, SidepanelHeader, SidepanelHeaderActions, SidepanelHeaderTitle, SidepanelSearch } from '@rocket.chat/fuselage';
import { GenericNoResults, useMergedRefsV2, useShortTimeAgo } from '@rocket.chat/ui-client';
import { usePermission, useUserId, useUserPreference } from '@rocket.chat/ui-contexts';
import type { ChangeEvent, KeyboardEvent } from 'react';
import { useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import TeamsListWrapper from './TeamsListWrapper';
import TeamsPanelCollapser from './TeamsPanelCollapser';
import TeamsPanelEmpty from './TeamsPanelEmpty';
import { useSaveSidebarTeams, useSidebarTeams } from './hooks/useSidebarTeams';
import { useTeamSubscriptions, useTeamsList } from './hooks/useTeamsList';
import { useTeamsListDrag } from './hooks/useTeamsListDrag';
import { useTeamsPanelStore } from './teamsPanelStore';
import type { RoomListItemViewMode } from '../../components/RoomListItem/RoomListItem';
import CreateTeamModal from '../../navbar/NavBarPagesGroup/actions/CreateTeamModalWithData';
import { useCreateRoomModal } from '../../navbar/NavBarPagesGroup/hooks/useCreateRoomModal';
import RoomListRow from '../RoomList/RoomListRow';
import RoomListRowWrapper from '../RoomList/RoomListRowWrapper';
import SidebarVirtualList from '../components/SidebarVirtualList';
import { usePreventDefault } from '../hooks/usePreventDefault';
import { useRingingCalls } from '../hooks/useRingingCalls';
import { useShortcutOpenMenu } from '../hooks/useShortcutOpenMenu';
import { isSmallSearch } from '../lib/isSmallSearch';

const TeamsPanel = () => {
	const { t } = useTranslation();
	const userId = useUserId();
	const canCreateTeam = usePermission('create-team');
	const createTeam = useCreateRoomModal(CreateTeamModal);

	const searchId = useId();
	const searchButtonRef = useRef<HTMLButtonElement>(null);
	const [searchOpen, setSearchOpen] = useState(false);
	const [filterText, setFilterText] = useState('');
	const filtering = Boolean(filterText.trim());

	const closeSearch = () => {
		setSearchOpen(false);
		setFilterText('');
		searchButtonRef.current?.focus();
	};

	const allTeams = useTeamSubscriptions();
	const expandedTeams = useTeamsPanelStore((state) => state.expandedTeams);
	const toggleTeam = useTeamsPanelStore((state) => state.toggleTeam);
	const { teamsUnreads } = useSidebarTeams();
	const { moveTeam, setTeamUnreads } = useSaveSidebarTeams();
	const teams = useTeamsList({ teams: allTeams, expandedTeams, filterText, teamsUnreads });
	const teamKeys = useMemo(() => allTeams.map(({ key }) => key), [allTeams]);
	const hasTeams = allTeams.length > 0;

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

	const virtualGroups = useMemo(() => teams.map((team) => ({ key: team.key, group: team, items: team.rooms })), [teams]);

	const preventDefaultRef = usePreventDefault();
	const shortcutOpenMenuRef = useShortcutOpenMenu();
	const { ref: dragRef, source: dragSource } = useTeamsListDrag(allTeams, { teamKeys, canReorder: !filtering });
	const ref = useMergedRefsV2(preventDefaultRef, shortcutOpenMenuRef, dragRef);

	const isTeamDragged = (teamKey: string) => dragSource?.key === teamKey;

	return (
		<>
			<SidepanelHeader>
				<SidepanelHeaderTitle role='heading' aria-level={2}>
					{t('Teams')}
				</SidepanelHeaderTitle>
				<SidepanelHeaderActions>
					{hasTeams && (
						<IconButton
							ref={searchButtonRef}
							icon='magnifier'
							size='small'
							title={t('Search')}
							aria-label={t('Search_teams_and_rooms')}
							aria-expanded={searchOpen}
							aria-controls={searchId}
							pressed={searchOpen}
							onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
						/>
					)}
					{canCreateTeam && <IconButton icon='pencil-box' size='small' title={t('Teams_New_Title')} onClick={createTeam} />}
				</SidepanelHeaderActions>
			</SidepanelHeader>
			{hasTeams && searchOpen && (
				<SidepanelSearch
					variant='rooms-list'
					id={searchId}
					small={isSmallSearch(sidebarViewMode)}
					autoFocus
					value={filterText}
					onChange={(event: ChangeEvent<HTMLInputElement>) => setFilterText(event.currentTarget.value)}
					onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
						if (event.key === 'Escape') {
							closeSearch();
						}
					}}
					placeholder={t('Search_teams_and_rooms')}
					aria-label={t('Search_teams_and_rooms')}
				/>
			)}
			{!hasTeams && <TeamsPanelEmpty />}
			{hasTeams && teams.length === 0 && <GenericNoResults />}
			{teams.length > 0 && (
				<Box position='relative' overflow='hidden' height='full' ref={ref}>
					<SidebarVirtualList
						groups={virtualGroups}
						as={TeamsListWrapper}
						getItemKey={(item) => item._id}
						renderGroup={(team) => (
							<TeamsPanelCollapser
								data-drag-key={team.key}
								data-drag-kind='group'
								data-drag-group={team.key}
								dragging={isTeamDragged(team.key)}
								team={team}
								canMoveUp={!filtering && teamKeys.indexOf(team.key) > 0}
								canMoveDown={!filtering && teamKeys.indexOf(team.key) < teamKeys.length - 1}
								onMoveUp={() => moveTeam(teamKeys, team.key, 'up')}
								onMoveDown={() => moveTeam(teamKeys, team.key, 'down')}
								onSetUnreads={(option, value) => setTeamUnreads(teamKeys, team.key, option, value)}
								noncollapsible={filtering}
								onToggle={() => toggleTeam(team.key)}
							/>
						)}
						renderItem={(item, _itemIndex, team, _teamIndex, rowIndex) => (
							<RoomListRowWrapper data-index={rowIndex} data-drag-key={item.rid} data-drag-kind='item' data-drag-group={team.key}>
								<RoomListRow data={itemData} item={item} videoConfActions={ringingCalls.get(item.rid)} dragging={isTeamDragged(team.key)} />
							</RoomListRowWrapper>
						)}
					/>
				</Box>
			)}
		</>
	);
};

export default TeamsPanel;

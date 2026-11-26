import type { IRoom } from '@rocket.chat/core-typings';
import { Badge, NavBarItem } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useLayout, useRouter, useUserSubscriptions } from '@rocket.chat/ui-contexts';
import type { HTMLAttributes } from 'react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { RoomManager } from '../../lib/RoomManager';
import { useTeamSubscriptions, useTeamsUnreadInfo } from '../TeamsPanel/hooks/useTeamsList';
import { useTeamsPanelStore } from '../TeamsPanel/teamsPanelStore';
import { useSidebarRailSection } from '../hooks/useSidebarRailSection';
import { useUnreadDisplay } from '../hooks/useUnreadDisplay';

const query = { open: { $ne: false } };

type SidebarRailTeamsProps = Omit<HTMLAttributes<HTMLElement>, 'is' | 'color'>;

const SidebarRailTeams = (props: SidebarRailTeamsProps) => {
	const { t } = useTranslation();
	const router = useRouter();
	const { sidebar } = useLayout();
	const { available, section, setSection } = useSidebarRailSection();
	const expandTeam = useTeamsPanelStore((state) => state.expandTeam);
	const subscriptions = useUserSubscriptions(query);
	const teams = useTeamSubscriptions();
	const unreadInfo = useTeamsUnreadInfo(teams);
	const { unreadTitle, unreadVariant, showUnread, unreadCount } = useUnreadDisplay(unreadInfo);
	const pressed = section === 'teams' && !sidebar.overlayed;
	const title = t('Teams');

	const findTeam = (rid: IRoom['_id']) => teams.find(({ main, rooms }) => main.rid === rid || rooms.some((room) => room.rid === rid));

	const handleClick = useStableCallback(() => {
		const rid = RoomManager.opened;
		const team = rid ? findTeam(rid) : undefined;

		if (team) {
			expandTeam(team.key);
		}

		setSection('teams');
		router.navigate('/home');
	});

	const handleRoomOpened = useStableCallback((rid: IRoom['_id']) => {
		if (section !== 'teams') {
			return;
		}

		const team = findTeam(rid);

		if (team) {
			expandTeam(team.key);
			return;
		}

		if (subscriptions.some((subscription) => subscription.rid === rid)) {
			setSection('inbox');
		}
	});

	useEffect(() => RoomManager.on('opened', handleRoomOpened), [handleRoomOpened]);

	if (!available) {
		return null;
	}

	return (
		<NavBarItem
			{...props}
			icon='team'
			title={title}
			aria-label={showUnread ? t('__unreadTitle__from__roomTitle__', { unreadTitle, roomTitle: title }) : title}
			badge={showUnread ? <Badge variant={unreadVariant}>{unreadCount.total > 99 ? '99+' : unreadCount.total}</Badge> : undefined}
			pressed={pressed}
			aria-current={pressed ? 'page' : undefined}
			onClick={handleClick}
		/>
	);
};

export default SidebarRailTeams;

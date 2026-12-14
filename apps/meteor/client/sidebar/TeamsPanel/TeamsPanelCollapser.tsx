import { Badge, IconButton, SidebarCollapseGroup, SidebarCollapseGroupMenu } from '@rocket.chat/fuselage';
import { useDeferredMenuMount } from '@rocket.chat/ui-client';
import type { HTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';

import TeamsPanelMenu from './TeamsPanelMenu';
import type { TeamUnreadOptions } from './hooks/useSidebarTeams';
import type { SidebarTeam } from './hooks/useTeamsList';
import { useUnreadDisplay } from '../hooks/useUnreadDisplay';

type TeamsPanelCollapserProps = {
	team: SidebarTeam;
	canMoveUp: boolean;
	canMoveDown: boolean;
	onMoveUp: () => void;
	onMoveDown: () => void;
	onSetUnreads: (option: keyof TeamUnreadOptions, value: boolean) => void;
	onToggle: () => void;
	noncollapsible?: boolean;
	dragging?: boolean;
} & Omit<HTMLAttributes<HTMLDivElement>, 'onClick' | 'onKeyDown' | 'onToggle'>;

const TeamsPanelCollapser = ({
	team,
	canMoveUp,
	canMoveDown,
	onMoveUp,
	onMoveDown,
	onSetUnreads,
	onToggle,
	noncollapsible,
	...props
}: TeamsPanelCollapserProps) => {
	const { t } = useTranslation();
	const { unreadTitle, unreadVariant, showUnread, unreadCount } = useUnreadDisplay(team.unreadInfo);
	const { mounted: menuMounted, requestMount, mountNow } = useDeferredMenuMount();
	const toggleLabel = team.expanded ? t('Collapse_group', { group: team.title }) : t('Expand_group', { group: team.title });

	return (
		<SidebarCollapseGroup
			title={team.title}
			role='listitem'
			expanded={team.expanded}
			noncollapsible={noncollapsible}
			badge={
				showUnread ? (
					<Badge variant={unreadVariant} title={unreadTitle} aria-label={unreadTitle} role='status'>
						{unreadCount.total}
					</Badge>
				) : undefined
			}
			menu={
				<SidebarCollapseGroupMenu>
					{menuMounted ? (
						<TeamsPanelMenu
							team={team}
							canMoveUp={canMoveUp}
							canMoveDown={canMoveDown}
							onMoveUp={onMoveUp}
							onMoveDown={onMoveDown}
							onSetUnreads={onSetUnreads}
						/>
					) : (
						<IconButton tabIndex={-1} aria-hidden size='mini' icon='kebab' onPointerDown={mountNow} />
					)}
				</SidebarCollapseGroupMenu>
			}
			aria-label={noncollapsible ? undefined : toggleLabel}
			onFocus={mountNow}
			onPointerEnter={requestMount}
			onToggle={onToggle}
			{...props}
		/>
	);
};

export default TeamsPanelCollapser;

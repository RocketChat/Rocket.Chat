import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';

import SidePanelTagIcon from './SidePanelTagIcon';
import SidePanelTag from './layout/SidePanelTag';
import { useParentTeamData } from './useParentTeamData';

export type SidePanelParentTeamProps = { room: SubscriptionWithRoom };

const SidePanelParentTeam = ({ room }: SidePanelParentTeamProps) => {
	const { teamName, shouldDisplayTeam, teamInfoError, isTeamPublic } = useParentTeamData(room.teamId);

	if (teamInfoError || !shouldDisplayTeam) {
		return null;
	}

	return <SidePanelTag icon={<SidePanelTagIcon icon={{ name: isTeamPublic ? 'team' : 'team-lock' }} />}>{teamName}</SidePanelTag>;
};

export default SidePanelParentTeam;

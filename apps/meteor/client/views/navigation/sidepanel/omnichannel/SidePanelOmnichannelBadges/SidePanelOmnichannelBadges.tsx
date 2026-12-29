import type { IOmnichannelRoom } from '@rocket.chat/core-typings';

import RoomActivityIcon from '../../../../omnichannel/components/RoomActivityIcon';
import { useOmnichannelPriorities } from '../../../../omnichannel/hooks/useOmnichannelPriorities';
import SidePanelPriorityTag from './SidePanelPriorityTag';

export type SidePanelOmnichannelBadgesProps = { room: IOmnichannelRoom };

const SidePanelOmnichannelBadges = ({ room }: SidePanelOmnichannelBadgesProps) => {
	const { enabled: isPriorityEnabled } = useOmnichannelPriorities();

	return (
		<>
			{isPriorityEnabled ? <SidePanelPriorityTag priorityWeight={room.priorityWeight} /> : null}
			<RoomActivityIcon room={room} />
		</>
	);
};

export default SidePanelOmnichannelBadges;

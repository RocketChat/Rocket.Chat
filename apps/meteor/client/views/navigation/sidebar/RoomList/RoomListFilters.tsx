import { forwardRef } from 'react';
import type { Components } from 'react-virtuoso';

import { useOmnichannelEnabled } from '../../../omnichannel/hooks/useOmnichannelEnabled';
import RoomListHeader from './layout/RoomListHeader';
import OmnichannelFilters from './OmnichannelFilters';
import TeamCollabFilters from './TeamCollabFilters';

const RoomListFilters: Components['Header'] = forwardRef(function RoomListWrapper(_, ref) {
	const showOmnichannel = useOmnichannelEnabled();

	return (
		<RoomListHeader ref={ref}>
			<TeamCollabFilters />
			{showOmnichannel && <OmnichannelFilters />}
		</RoomListHeader>
	);
});

export default RoomListFilters;

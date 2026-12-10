import { forwardRef } from 'react';
import type { Components } from 'react-virtuoso';

import OmnichannelFilters from './OmnichannelFilters';
import TeamCollabFilters from './TeamCollabFilters';
import RoomListHeader from './layout/RoomListHeader';
import { useOmnichannelEnabled } from '../../../omnichannel/hooks/useOmnichannelEnabled';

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

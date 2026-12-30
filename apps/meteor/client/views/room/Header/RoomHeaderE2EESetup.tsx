import { lazy } from 'react';

import { useE2EERoomStatus } from '../hooks/useE2EERoomStatus';
import RoomHeader from './RoomHeader';
import type { RoomHeaderProps } from './RoomHeader';

const RoomToolboxE2EESetup = lazy(() => import('./RoomToolbox/RoomToolboxE2EESetup'));

const RoomHeaderE2EESetup = ({ room }: RoomHeaderProps) => {
	const { blockedBy } = useE2EERoomStatus(room._id);

	if (blockedBy) {
		return (
			<RoomHeader
				room={room}
				slots={{
					toolbox: {
						content: <RoomToolboxE2EESetup />,
					},
				}}
			/>
		);
	}

	return <RoomHeader room={room} />;
};

export default RoomHeaderE2EESetup;

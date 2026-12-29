import { useEffect } from 'react';

import { useE2EERoom } from './useE2EERoom';
import { useE2EERoomState } from './useE2EERoomState';

export const useE2EERoomKeyUpgrade = (rid: string): void => {
	const e2eRoom = useE2EERoom(rid);
	const e2eRoomState = useE2EERoomState(rid);

	useEffect(() => {
		if (e2eRoomState === 'READY') {
			void e2eRoom?.upgradeKey();
		}
	}, [e2eRoom, e2eRoomState]);
};

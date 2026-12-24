import { useContext, useMemo } from 'react';

import { E2EESearchContext } from '../E2EESearchContext.js';

/** What the host offers for the local search: whether it has an index, and the actions on rooms and settings. */
export const useE2EESearchActions = () => {
	const { available, canIndexRoom, indexRoom, openSettings, requestRoomCatchUp } = useContext(E2EESearchContext);
	return useMemo(
		() => ({ available, canIndexRoom, indexRoom, openSettings, requestRoomCatchUp }),
		[available, canIndexRoom, indexRoom, openSettings, requestRoomCatchUp],
	);
};

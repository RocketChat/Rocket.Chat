import { useE2EESearchActions } from '@rocket.chat/ui-contexts';
import { useEffect } from 'react';

/** Catches up the room in the local search index while its search is open. */
export const useLocalSearchIndexRoomCatchUp = (rid: string, enabled: boolean): void => {
	const { requestRoomCatchUp } = useE2EESearchActions();
	useEffect(() => {
		if (enabled) requestRoomCatchUp(rid);
	}, [enabled, rid, requestRoomCatchUp]);
};

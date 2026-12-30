import type { RoomToolboxActionConfig } from '@rocket.chat/ui-contexts';
import { lazy, useMemo } from 'react';

import { useRoom } from '../../views/room/contexts/RoomContext';
import { useRoomEncryption } from '../../views/room/Header/icons/useRoomEncryption';

const MessageSearchTab = lazy(() => import('../../views/room/contextualBar/MessageSearchTab'));

export const useRocketSearchRoomAction = () => {
	const encryption = useRoomEncryption(useRoom());
	const matrix = encryption !== 'clear' && encryption !== 'native';

	return useMemo((): RoomToolboxActionConfig | undefined => {
		if (matrix) {
			return undefined;
		}

		return {
			id: 'rocket-search',
			groups: ['channel', 'group', 'direct', 'direct_multiple', 'live', 'team'],
			title: 'Search_Messages',
			icon: 'magnifier',
			tabComponent: MessageSearchTab,
			order: 5,
		};
	}, [matrix]);
};

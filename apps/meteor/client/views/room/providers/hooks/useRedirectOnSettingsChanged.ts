import type { ISubscription } from '@rocket.chat/core-typings';
import { useRouter } from '@rocket.chat/ui-contexts';
import { useEffect } from 'react';

import { LegacyRoomManager } from '../../../../lib/LegacyRoomManager';
import { roomCoordinator } from '../../../../lib/rooms/roomCoordinator';

export const useRedirectOnSettingsChanged = (subscription?: ISubscription | null) => {
	const router = useRouter();

	const { rid, t, name } = subscription ?? {};

	useEffect(() => {
		if (!rid || !t || !name) {
			return;
		}

		const routeConfig = roomCoordinator.getRoomDirectives(t).config.route;
		const params = router.getRouteParameters();
		const routeName = router.getRouteName();
		if (!routeConfig?.path || !routeName || !params.name) {
			return;
		}

		if (routeConfig.name === routeName && params.name === name) {
			return;
		}

		const routeRoomType = roomCoordinator.getRouteNameIdentifier(routeName);
		if (routeRoomType) {
			const oldKey = routeRoomType + params.name;
			if (LegacyRoomManager.openedRooms[oldKey]?.rid === rid) {
				LegacyRoomManager.close(oldKey);
			}
		}

		router.navigate({
			pattern: routeConfig.path,
			params: { ...params, name },
			search: router.getSearchParameters(),
		});
	}, [rid, t, name, router]);
};

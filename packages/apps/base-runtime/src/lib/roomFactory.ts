import type { IRoom } from '@rocket.chat/apps-engine/definition/rooms/IRoom';
import type { AppManager } from '@rocket.chat/apps/dist/server/AppManager';

import type { AppAccessors } from './accessors/mod';
import { createHostClient } from './host';
import { Room } from './room';

const getMockAppManager = (senderFn: AppAccessors['senderFn']) => {
	const host = createHostClient(senderFn);

	return {
		getBridges: () => ({
			getInternalBridge: () => ({
				doGetUsernamesOfRoomById: (roomId: string) => host.request('internal.getUsernamesOfRoomById', { roomId }),
			}),
		}),
	};
};

export default function createRoom(room: IRoom, senderFn: AppAccessors['senderFn']) {
	const mockAppManager = getMockAppManager(senderFn);

	return new Room(room, mockAppManager as unknown as AppManager);
}

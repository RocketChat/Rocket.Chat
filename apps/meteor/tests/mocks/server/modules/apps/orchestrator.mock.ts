import type { IAppRoomsConverter, IAppServerOrchestrator, IAppUsersConverter, IAppVisitorsConverter } from '@rocket.chat/apps';

import { RoomsMock } from './models/Rooms.mock';
import { UsersMock } from './models/Users.mock';
import { AppUsersConverter } from '../../../../../server/modules/apps/converters/users';

type LookupConverters = {
	rooms: Pick<IAppRoomsConverter, 'convertById'>;
	users: Pick<IAppUsersConverter, 'convertById' | 'convertToApp'>;
	visitors: Pick<IAppVisitorsConverter, 'convertById'>;
};

const { GENERAL, LivechatRoom } = RoomsMock.convertedData;
const rooms = new Map([GENERAL, LivechatRoom].map((room) => [room.id, room]));
const user = UsersMock.convertedData['rocket.cat'];

const converters: LookupConverters = {
	visitors: { convertById: async () => undefined },
	users: {
		convertById: async (id) => (id === user.id ? user : undefined),
		convertToApp: AppUsersConverter.prototype.convertToApp,
	},
	rooms: {
		convertById: async (id) => rooms.get(id),
	},
};

export const converterOrchestrator = {
	getConverters: () => ({ get: (key: keyof LookupConverters) => converters[key] }),
} as unknown as IAppServerOrchestrator;

import { RoomsMock } from './models/Rooms.mock';
import { UsersMock } from './models/Users.mock';
import type { ConverterLookup, LookupConverters } from '../../../../../server/modules/apps/converters/ConverterLookup';
import { AppUsersConverter } from '../../../../../server/modules/apps/converters/users';

const { GENERAL, LivechatRoom } = RoomsMock.convertedData;
const rooms = new Map([GENERAL, LivechatRoom].map((room) => [room.id, room]));
const user = UsersMock.convertedData['rocket.cat'];

const converters: LookupConverters = {
	contacts: { convertById: async () => undefined },
	departments: { convertById: async () => undefined },
	visitors: { convertById: async () => undefined },
	users: {
		convertById: async (id) => (id === user.id ? user : undefined),
		convertToApp: AppUsersConverter.prototype.convertToApp,
	},
	rooms: {
		convertById: async (id) => rooms.get(id),
	},
};

export const converterOrchestrator: ConverterLookup = {
	getConverters: () => ({ get: (key) => converters[key] }),
};

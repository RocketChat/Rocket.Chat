import type { IMessageRaw } from '@rocket.chat/apps-engine/definition/messages';
import type { IRoom, IRoomRaw } from '@rocket.chat/apps-engine/definition/rooms';
import type { GetMessagesOptions, GetRoomsFilters, GetRoomsOptions } from '@rocket.chat/apps-engine/definition/rooms/IGetMessagesOptions';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';
import { z } from 'zod';

import { request, shaped, type } from '../../rpc/contract';
import { messageShape, Ref, roomShape } from './shared';

const usernames = z.array(z.string());
const sortDirection = z.enum(['asc', 'desc']);

/** A new room has no id yet. */
const newRoomShape = shaped<IRoom>()({ type: z.string() });
const newDiscussionShape = shaped<IRoom>()({ creator: Ref, parentRoom: Ref });

const filtersShape = shaped<GetRoomsFilters>()({
	types: z.array(z.string()).optional(),
	discussions: z.boolean().optional(),
	teams: z.boolean().optional(),
});
const roomsOptionsShape = shaped<GetRoomsOptions>()({ limit: z.number().optional(), skip: z.number().optional() });
const messagesOptionsShape = shaped<GetMessagesOptions>()({
	limit: z.number(),
	showThreadMessages: z.boolean(),
	skip: z.number().optional(),
	sort: z.record(z.string(), sortDirection).optional(),
});
const unreadOptionsShape = shaped<GetMessagesOptions>()({
	limit: z.number(),
	skip: z.number(),
	showThreadMessages: z.boolean(),
	sort: z.record(z.string(), sortDirection),
});

/** The host calls of the room domain, with the input each accepts and the answer it gives. */
export const room = {
	create: request({
		input: z.strictObject({ room: newRoomShape, members: usernames }),
		output: type<string | undefined>(),
	}),
	getById: request({
		input: z.strictObject({ roomId: z.string() }),
		output: type<IRoom | undefined>(),
	}),
	getByName: request({
		input: z.strictObject({ roomName: z.string() }),
		output: type<IRoom | undefined>(),
	}),
	getCreatorById: request({
		input: z.strictObject({ roomId: z.string() }),
		output: type<IUser | undefined>(),
	}),
	getCreatorByName: request({
		input: z.strictObject({ roomName: z.string() }),
		output: type<IUser | undefined>(),
	}),
	getDirectByUsernames: request({
		input: z.strictObject({ usernames }),
		output: type<IRoom | undefined>(),
	}),
	getMembers: request({
		input: z.strictObject({ roomId: z.string() }),
		output: type<IUser[] | undefined>(),
	}),
	getAllRooms: request({
		input: z.strictObject({ filters: filtersShape.optional(), options: roomsOptionsShape.optional() }),
		output: type<IRoomRaw[] | undefined>(),
	}),
	/** The room is a change set from the room builder or a whole room from the room extender. */
	update: request({
		input: z.strictObject({ room: roomShape, members: usernames }),
		output: type<void>(),
	}),
	createDiscussion: request({
		input: z.strictObject({
			room: newDiscussionShape,
			parentMessage: messageShape.optional(),
			reply: z.string().optional(),
			members: usernames,
		}),
		output: type<string | undefined>(),
	}),
	delete: request({
		input: z.strictObject({ room: z.string() }),
		output: type<void>(),
	}),
	getModerators: request({
		input: z.strictObject({ roomId: z.string() }),
		output: type<IUser[] | undefined>(),
	}),
	getOwners: request({
		input: z.strictObject({ roomId: z.string() }),
		output: type<IUser[] | undefined>(),
	}),
	getLeaders: request({
		input: z.strictObject({ roomId: z.string() }),
		output: type<IUser[] | undefined>(),
	}),
	getMessages: request({
		input: z.strictObject({ roomId: z.string(), options: messagesOptionsShape }),
		output: type<IMessageRaw[] | undefined>(),
	}),
	removeUsers: request({
		input: z.strictObject({ roomId: z.string(), usernames }),
		output: type<void>(),
	}),
	getUnreadByUser: request({
		input: z.strictObject({ roomId: z.string(), uid: z.string(), options: unreadOptionsShape }),
		output: type<IMessageRaw[] | undefined>(),
	}),
	getUserUnreadMessageCount: request({
		input: z.strictObject({ roomId: z.string(), uid: z.string() }),
		output: type<number | undefined>(),
	}),
};

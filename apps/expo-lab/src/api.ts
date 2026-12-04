import type { IEditedMessage, IMessage } from '@rocket.chat/core-typings';

import { mock } from './chatConfig';
import { mockAvatar, mockMessages, mockRooms } from './mockData';
import type { Session } from './session';

export type RoomType = 'c' | 'p' | 'd' | 'l';

export type RoomItem = {
	rid: string;
	t: RoomType;
	name: string;
	title: string;
	unread: number;
	sortKey: string;
	lastMessageText?: string;
	lastMessageUser?: string;
	lm?: string;
};

// JSON turns every Date into an ISO string
type Serialized<T> = T extends Date ? string : T extends object ? { [K in keyof T]: Serialized<T[K]> } : T;

// What channels.history, groups.history and im.history return per message; the optional fields are what the web room message reads
export type ChatMessage = Serialized<
	Pick<IMessage, '_id' | 'rid' | 'msg' | 'ts' | 'u' | '_updatedAt'> &
		Partial<
			Pick<
				IMessage,
				| 'md'
				| 'blocks'
				| 'attachments'
				| 'reactions'
				| 'mentions'
				| 'channels'
				| 'urls'
				| 'tmid'
				| 'tcount'
				| 'tlm'
				| 't'
				| 'groupable'
				| 'emoji'
				| 'alias'
				| 'avatar'
			> &
				Pick<IEditedMessage, 'editedAt' | 'editedBy'>
		>
>;

type Subscription = {
	rid: string;
	t: RoomType;
	name: string;
	fname?: string;
	open: boolean;
	unread: number;
	lr?: string;
	ts?: string;
	_updatedAt: string;
};

export async function listRooms({ sdk }: Session): Promise<RoomItem[]> {
	if (mock) return mockRooms;
	// Not in rest-typings, so no typed `rest.get`.
	const [response, roomsResponse] = await Promise.all([
		sdk.rest.send('/v1/subscriptions.get', 'GET'),
		sdk.rest.send('/v1/rooms.get', 'GET'),
	]);
	const { update } = (await response.json()) as { update: Subscription[] };
	const { update: rooms } = (await roomsResponse.json()) as {
		update: { _id: string; lm?: string; lastMessage?: { msg?: string; u?: { username?: string } } }[];
	};
	const roomData = new Map(rooms.map((r) => [r._id, r]));
	return update
		.filter((s) => s.open)
		.map((s) => {
			const room = roomData.get(s.rid);
			return {
				rid: s.rid,
				t: s.t,
				name: s.name,
				title: s.fname || s.name,
				unread: s.unread,
				sortKey: String(room?.lm ?? s.ts ?? s._updatedAt),
				lm: room?.lm,
				lastMessageText: room?.lastMessage?.msg,
				lastMessageUser: room?.lastMessage?.u?.username,
			};
		})
		.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
}

// A direct room shows the avatar of the other user, whose username is the subscription name; any other room has its own
export const roomAvatarUrl = ({ serverUrl }: Session, room: RoomItem) => {
	if (mock) return mockAvatar(room.name);
	if (room.t === 'd') return `${serverUrl}/avatar/${encodeURIComponent(room.name)}`;
	return `${serverUrl}/avatar/room/${room.rid}`;
};

export const userAvatarUrl = ({ serverUrl }: Session, username: string) =>
	mock ? mockAvatar(username) : `${serverUrl}/avatar/${encodeURIComponent(username)}`;

const historyEndpoint = { c: '/v1/channels.history', p: '/v1/groups.history', d: '/v1/im.history' } as const;

// Newest first, as the server returns it.
export async function loadHistory({ sdk }: Session, room: RoomItem, count = 40): Promise<ChatMessage[]> {
	if (mock) return mockMessages;
	if (room.t === 'l') return [];
	const { messages } = await sdk.rest.get(historyEndpoint[room.t], { roomId: room.rid, count });
	return messages;
}

export async function sendMessage({ sdk }: Session, rid: string, msg: string): Promise<void> {
	if (mock) return;
	await sdk.rest.post('/v1/chat.sendMessage', { message: { rid, msg } });
}

export type RoomSubscription = { ready: () => Promise<unknown>; stop: () => void };

export function subscribeRoom({ sdk }: Session, rid: string, onMessage: (message: ChatMessage) => void): RoomSubscription {
	if (mock) return { ready: () => Promise.resolve(), stop: () => undefined };
	return sdk.stream('room-messages', rid, (m) => onMessage(m as unknown as ChatMessage));
}

export type UiKitBlockAction = { appId: string; blockId: string; actionId: string; value?: string };

export async function postBlockAction({ sdk }: Session, action: UiKitBlockAction, context: { rid: string; mid: string }): Promise<void> {
	if (mock) return;
	const triggerId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
	await sdk.rest.post(`/apps/ui.interaction/${action.appId}` as '/apps/ui.interaction/:id', {
		type: 'blockAction' as const,
		actionId: action.actionId,
		payload: { blockId: action.blockId, value: action.value },
		container: { type: 'message' as const, id: context.mid },
		rid: context.rid,
		mid: context.mid,
		triggerId,
	});
}

// RN's fetch Response is a polyfill, so `instanceof Response` is false for rejections from the SDK.
export const isHttpError = (e: unknown): e is { status: number } => typeof e === 'object' && e !== null && 'status' in e;

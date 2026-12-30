import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import { clearMatrixQuotes, deleteMatrixQuote, refreshMatrixQuotes } from '@rocket.chat/e2ee-matrix/MatrixQuoteCache';
import { Emitter } from '@rocket.chat/emitter';
import { createPredicateFromFilter } from '@rocket.chat/mongo-adapter';
import { clientCallbacks } from '@rocket.chat/ui-client';
import type { Filter } from 'mongodb';

import { Messages, Subscriptions } from '../stores';
import { clearMatrixOutbox } from './chats/matrixOutbox';
import { roomMessageDeletes } from './e2eeSearch/roomMessageDeletes';
import { queryClient } from './queryClient';
import { roomsQueryKeys } from './queryKeys';
import { upsertMessage, RoomHistoryManager } from './RoomHistoryManager';
import { RoomManager } from './RoomManager';
import { roomCoordinator } from './rooms/roomCoordinator';
import { sdk } from './SDKClient';
import { fireGlobalEvent } from './utils/fireGlobalEvent';
import { getConfig } from './utils/getConfig';
import { modifyMessageOnFilesDelete } from './utils/modifyMessageOnFilesDelete';

const maxRoomsOpen = parseInt(getConfig('maxRoomsOpen') ?? '5') || 5;

type ListenRoomPropsByRidProps = keyof OpenedRoom;
type ListenRoomPropsByRidPropsEvent = `${string}/${ListenRoomPropsByRidProps}`;

const listener = new Emitter<{
	[key in ListenRoomPropsByRidPropsEvent]: undefined;
}>();

type OpenedRoom = {
	typeName: string;
	rid: IRoom['_id'];
	ready: boolean;
	dom?: Node;
	streamActive?: boolean;
	unreadSince: Date | undefined;
	lastSeen: Date;
	unreadFirstId?: string;
	stream?: {
		stop: () => void;
	};
};

const openedRooms: Record<string, OpenedRoom> = {};

function close(typeName: string) {
	if (openedRooms[typeName]) {
		openedRooms[typeName].stream?.stop();

		openedRooms[typeName].ready = false;

		delete openedRooms[typeName].dom;

		const { rid } = openedRooms[typeName];
		delete openedRooms[typeName];

		if (rid) {
			clearMatrixQuotes(rid);
			RoomManager.close(rid);
			return RoomHistoryManager.close(rid);
		}
	}
}

// A membership can end under a different display name than the route that opened it.
function closeByRid(rid: IRoom['_id']): boolean {
	clearMatrixOutbox(rid);
	let closed = false;
	for (const typeName in openedRooms) {
		if (openedRooms[typeName].rid === rid) {
			close(typeName);
			closed = true;
		}
	}
	return closed;
}

function closeOlderRooms() {
	if (Object.keys(openedRooms).length <= maxRoomsOpen) {
		return;
	}
	const roomsToClose = Object.values(openedRooms)
		.sort((a, b) => b.lastSeen.getTime() - a.lastSeen.getTime())
		.slice(maxRoomsOpen);
	return Array.from(roomsToClose).map((roomToClose) => close(roomToClose.typeName));
}

function closeAllRooms() {
	for (const openedRoom of Object.values(openedRooms)) {
		close(openedRoom.typeName);
	}
}

function listenRoomPropsByRid<T extends ListenRoomPropsByRidProps>(
	rid: IRoom['_id'],
	prop: T,
): {
	subscribe: (cb: () => void) => () => void;
	getSnapshotValue: () => OpenedRoom[T];
} {
	return {
		subscribe: (cb: () => void) => {
			return listener.on(`${rid}/${prop}`, cb);
		},
		getSnapshotValue: (): OpenedRoom[T] => {
			return getOpenedRoomByRid(rid)?.[prop] as OpenedRoom[T];
		},
	};
}

function setPropertyByRid<T extends ListenRoomPropsByRidProps>(room: OpenedRoom, prop: T, value: OpenedRoom[T]): OpenedRoom[T] | undefined;
function setPropertyByRid<T extends ListenRoomPropsByRidProps>(rid: IRoom['_id'], prop: T, value: OpenedRoom[T]): OpenedRoom[T] | undefined;
function setPropertyByRid<T extends ListenRoomPropsByRidProps>(
	ridOrRoom: IRoom['_id'] | OpenedRoom,
	prop: T,
	value: OpenedRoom[T],
): OpenedRoom[T] | undefined {
	const room = typeof ridOrRoom === 'string' ? getOpenedRoomByRid(ridOrRoom) : ridOrRoom;
	const rid = typeof ridOrRoom === 'string' ? ridOrRoom : room?.rid;
	if (!room) {
		return;
	}
	room[prop] = value;
	listener.emit(`${rid}/${prop}`);
}

function getOpenedRoomByRid(rid: IRoom['_id']) {
	return Object.keys(openedRooms)
		.map((typeName) => openedRooms[typeName])
		.find((openedRoom) => openedRoom.rid === rid);
}

function createDeleteQuery({
	excludePinned,
	ignoreDiscussion,
	rid,
	ts,
	users,
	ids,
}: {
	rid: IMessage['rid'];
	excludePinned: boolean;
	ignoreDiscussion: boolean;
	ts: Record<string, Date>;
	users: string[];
	ids?: string[];
}) {
	const query: Filter<IMessage> = { rid };

	if (ids) {
		query._id = { $in: ids };
	} else {
		query.ts = ts;
	}
	if (excludePinned) {
		query.pinned = { $ne: true };
	}
	if (ignoreDiscussion) {
		query.drid = { $exists: false };
	}
	if (users?.length) {
		query['u.username'] = { $in: users };
	}

	return query;
}

const openRoom = (typeName: string, record: OpenedRoom) => {
	if (record.streamActive) {
		return;
	}

	const type = typeName.slice(0, 1);
	const name = typeName.slice(1);

	const room = roomCoordinator.getRoomDirectives(type).findRoom(name);

	if (!room) {
		return;
	}

	record.stream?.stop();
	const streams: ReturnType<typeof sdk.stream>[] = [];
	let stopped = false;

	streams.push(
		...[
			sdk.stream('room-messages', [record.rid], async (msg) => {
				// Should not send message to room if room has not loaded all the current messages
				// if (RoomHistoryManager.hasMoreNext(record.rid) !== false) {
				// 	return;
				// }
				// Do not load command messages into channel
				if (msg.t !== 'command') {
					if (msg.federation?.eventId && msg.federation.replacementRevision !== undefined) {
						refreshMatrixQuotes(record.rid, msg.federation.eventId);
					}
					if (msg.t === 'rm' || msg._hidden) deleteMatrixQuote(record.rid, msg._id);
					const subscription = Subscriptions.state.find(({ rid }) => rid === record.rid);
					const isNew = !Messages.state.find((record) => record._id === msg._id && record.temp !== true);

					// Measure and log message receive delay for messages
					if (msg.ts) {
						const receiveDelay = Date.now() - new Date(msg.ts).getTime();

						// Log warning if delay is significant (>2 seconds)
						if (receiveDelay > 2000) {
							console.warn(`[Message Delivery] High delay detected: ${receiveDelay}ms. Possible network or backend issue.`);
						}
					}

					await upsertMessage({ msg, subscription, shouldStore: () => !stopped });
					// The room was closed meanwhile, and may be open again with a stream and a history of its own.
					if (stopped) {
						return;
					}
					if (isNew) {
						await clientCallbacks.run('streamNewMessage', msg);
					}
				}

				await clientCallbacks.run('streamMessage', { ...msg, name: room.name || '' });

				fireGlobalEvent('new-message', {
					...msg,
					name: room.name || '',
					room: {
						type,
						name,
					},
				});
			}),

			// when we receive a messages imported event we just clear the room history and fetch it again
			sdk.stream('notify-room', [`${record.rid}/messagesImported`], async () => {
				RoomHistoryManager.clear(record.rid);
				await RoomHistoryManager.getMore(record.rid);
			}),
			sdk.stream('notify-room', [`${record.rid}/deleteMessage`], (msg) => {
				deleteMatrixQuote(record.rid, msg._id);
				Messages.state.delete(msg._id);

				// remove thread refenrece from deleted message
				Messages.state.update(
					(record) => record.tmid === msg._id,
					({ tmid: _, ...record }) => record,
				);

				roomMessageDeletes.emit('deleteMessage', { _id: msg._id, rid: record.rid });
			}),
			sdk.stream('notify-room', [`${record.rid}/deleteMessageBulk`], async (params) => {
				refreshMatrixQuotes(record.rid);
				void queryClient.resetQueries({ queryKey: roomsQueryKeys.threadPreviews(record.rid) });
				const query = createDeleteQuery(params);
				const predicate = createPredicateFromFilter(query);

				if (params.filesOnly) {
					Messages.state.update(predicate, (record) => modifyMessageOnFilesDelete(record, params.replaceFileAttachmentsWith));
					roomMessageDeletes.emit('deleteMessageBulk', params);
					return;
				}

				roomMessageDeletes.emit('deleteMessageBulk', params);

				if (params.showDeletedStatus) {
					return Messages.state.update(predicate, (record) => ({
						...record,
						t: 'rm',
						msg: '',
						urls: [],
						mentions: [],
						attachments: [],
						reactions: {},
					}));
				}

				return Messages.state.remove(predicate);
			}),

			sdk.stream('notify-room', [`${record.rid}/messagesRead`], ({ tmid, until }) => {
				if (tmid) {
					Messages.state.update(
						(record) => record.tmid === tmid && record.unread === true,
						({ unread: _, ...record }) => record,
					);
					return;
				}
				Messages.state.update(
					(r) =>
						r.rid === record.rid && r.unread === true && r.ts.getTime() < until.getTime() && (r.tmid === undefined || r.tshow === true),
					({ unread: _, ...r }) => r,
				);
			}),
		],
	);

	const [streamRoomMessages] = streams;

	const stream = {
		stop: () => {
			stopped = true;
			streams.forEach((stream) => stream.stop());
		},
	};
	record.stream = stream;

	// An invite can be refused before acceptance. Only the current stream can enable the composer.
	streamRoomMessages.onChange(({ msg }) => {
		if (msg === 'ready' && openedRooms[typeName] === record && record.stream === stream) {
			setPropertyByRid(record, 'streamActive', true);
		}
	});

	record.ready = true;
};

function open({ typeName, rid }: { typeName: string; rid: IRoom['_id'] }) {
	if (!openedRooms[typeName]) {
		openedRooms[typeName] = {
			typeName,
			rid,
			ready: false,
			unreadSince: undefined,
			lastSeen: new Date(),
		};
	}

	openedRooms[typeName].lastSeen = new Date();

	if (openedRooms[typeName].ready) {
		closeOlderRooms();
	}

	openRoom(typeName, openedRooms[typeName]);
}

let openedRoom: string | undefined = undefined;

export const LegacyRoomManager = {
	get openedRoom() {
		return openedRoom;
	},

	set openedRoom(rid) {
		openedRoom = rid;
	},

	get openedRooms() {
		return openedRooms;
	},
	listenRoomPropsByRid,
	setPropertyByRid,
	getOpenedRoomByRid,

	close,

	closeByRid,

	closeAllRooms,

	open,
};

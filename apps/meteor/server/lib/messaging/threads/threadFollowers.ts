import type { IMessage, IRoom, IUser } from '@rocket.chat/core-typings';

export type ThreadParentMessage = Pick<IMessage, 'u' | 'tcount' | 'replies'>;
type Room = Pick<IRoom, 't' | 'uids'>;

const getFollowerIdsAfterReply = ({ u, tcount, replies = [] }: ThreadParentMessage, room: Room): IUser['_id'][] => [
	...replies,
	...(!tcount || !replies.length ? [u._id] : []),
	...(!tcount && room.t === 'd' ? (room.uids ?? []) : []),
];

export const getThreadUnreadUserIds = (
	parentMessage: ThreadParentMessage | null | undefined,
	room: Room,
	{ mentionIds, highlightIds, senderId }: { mentionIds: IUser['_id'][]; highlightIds: IUser['_id'][]; senderId: IUser['_id'] },
): IUser['_id'][] =>
	[...new Set([...(parentMessage ? getFollowerIdsAfterReply(parentMessage, room) : []), ...mentionIds, ...highlightIds])].filter(
		(userId) => userId !== senderId,
	);

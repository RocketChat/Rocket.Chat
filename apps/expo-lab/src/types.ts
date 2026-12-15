import type { IEditedMessage, IMessage } from '@rocket.chat/core-typings';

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
	ls?: string;
};

type Serialized<T> = T extends Date ? string : T extends object ? { [K in keyof T]: Serialized<T[K]> } : T;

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
				| 'replies'
				| 't'
				| 'groupable'
				| 'emoji'
				| 'alias'
				| 'avatar'
				| 'pinned'
				| 'starred'
			> &
				Pick<IEditedMessage, 'editedAt' | 'editedBy'>
		>
>;

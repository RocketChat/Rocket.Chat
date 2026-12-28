import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useEffect, useState } from 'react';

import type { ChatMessage } from '../types';
import { MessageListScreen } from './MessageListScreen';
import type { RoomRef } from './sdk';

type Props = { room: RoomRef; mode: 'pinned' | 'starred'; onBack: () => void; onOpenUser: (username: string) => void };

export function PinnedStarredScreen({ room, mode, onBack, onOpenUser }: Props) {
	const getPinned = useEndpoint('GET', '/v1/chat.getPinnedMessages');
	const getStarred = useEndpoint('GET', '/v1/chat.getStarredMessages');
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		let live = true;
		setLoading(true);
		const params = { roomId: room.rid };
		const request = mode === 'pinned' ? getPinned(params) : getStarred(params);
		void request
			.then(({ messages: list }) => live && setMessages(list))
			.catch(() => undefined)
			.finally(() => live && setLoading(false));
		return () => {
			live = false;
		};
	}, [getPinned, getStarred, room.rid, mode]);

	const label = mode === 'pinned' ? 'Pinned' : 'Starred';

	return (
		<MessageListScreen
			room={room}
			title={`${label} Messages`}
			messages={messages}
			loading={loading}
			emptyText={`No ${label.toLowerCase()} messages`}
			onBack={onBack}
			onOpenUser={onOpenUser}
		/>
	);
}

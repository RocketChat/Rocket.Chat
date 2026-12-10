import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import type { ChatMessage } from '../types';
import { MessageListScreen } from './MessageListScreen';
import type { RoomRef } from './sdk';
import { useTheme } from './theme';

const DEBOUNCE_MS = 300;

type Props = { room: RoomRef; onBack: () => void; onOpenUser: (username: string) => void };

export function SearchScreen({ room, onBack, onOpenUser }: Props) {
	const theme = useTheme();
	const [query, setQuery] = useState('');
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [loading, setLoading] = useState(false);

	const searchMessages = useEndpoint('GET', '/v1/chat.search');

	useEffect(() => {
		const searchText = query.trim();
		if (!searchText) {
			setMessages([]);
			setLoading(false);
			return;
		}
		let live = true;
		const timer = setTimeout(() => {
			setLoading(true);
			void searchMessages({ roomId: room.rid, searchText })
				.then(({ messages: list }) => live && setMessages(list))
				.catch(() => live && setMessages([]))
				.finally(() => live && setLoading(false));
		}, DEBOUNCE_MS);
		return () => {
			live = false;
			clearTimeout(timer);
		};
	}, [searchMessages, room.rid, query]);

	return (
		<MessageListScreen
			room={room}
			title='Search'
			messages={messages}
			loading={loading}
			emptyText={query.trim() ? 'No results' : 'Type to search messages'}
			header={
				<TextInput
					style={[styles.input, { borderColor: theme.stroke.light }]}
					value={query}
					onChangeText={setQuery}
					placeholder='Search messages'
					autoFocus
					autoCapitalize='none'
				/>
			}
			onBack={onBack}
			onOpenUser={onOpenUser}
		/>
	);
}

const styles = StyleSheet.create({
	input: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 8, fontSize: 16, marginBottom: 8 },
});

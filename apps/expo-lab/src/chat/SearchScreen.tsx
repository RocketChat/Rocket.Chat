import { useEffect, useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import type { ChatMessage } from '../types';
import { MessageListScreen } from './MessageListScreen';
import { useSDK, type RoomRef } from './sdk';

const DEBOUNCE_MS = 300;

type Props = { room: RoomRef; onBack: () => void; onOpenUser: (username: string) => void };

export function SearchScreen({ room, onBack, onOpenUser }: Props) {
	const { sdk } = useSDK();
	const [query, setQuery] = useState('');
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [loading, setLoading] = useState(false);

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
			void sdk.rest
				.get('/v1/chat.search', { roomId: room.rid, searchText })
				.then(({ messages: list }) => live && setMessages(list))
				.catch(() => live && setMessages([]))
				.finally(() => live && setLoading(false));
		}, DEBOUNCE_MS);
		return () => {
			live = false;
			clearTimeout(timer);
		};
	}, [sdk, room.rid, query]);

	return (
		<MessageListScreen
			room={room}
			title='Search'
			messages={messages}
			loading={loading}
			emptyText={query.trim() ? 'No results' : 'Type to search messages'}
			header={<TextInput style={styles.input} value={query} onChangeText={setQuery} placeholder='Search messages' autoFocus autoCapitalize='none' />}
			onBack={onBack}
			onOpenUser={onOpenUser}
		/>
	);
}

const styles = StyleSheet.create({
	input: { borderWidth: 1, borderColor: '#cbced1', borderRadius: 4, paddingHorizontal: 12, paddingVertical: 8, fontSize: 16, marginBottom: 8 },
});

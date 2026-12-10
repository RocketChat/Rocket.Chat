import type { ReactNode } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ChatMessage } from '../types';
import { toggleReaction } from './MessageActions';
import { MessageRow } from './MessageRow';
import { useSDK, type RoomRef } from './sdk';

type Props = {
	room: RoomRef;
	title: string;
	messages: ChatMessage[];
	loading: boolean;
	emptyText: string;
	header?: ReactNode;
	onBack: () => void;
	onOpenUser: (username: string) => void;
};

export function MessageListScreen({ room, title, messages, loading, emptyText, header, onBack, onOpenUser }: Props) {
	const { sdk, serverUrl, uid, token } = useSDK();
	const username = sdk.account.user?.username;
	const headers = { 'X-User-Id': uid, 'X-Auth-Token': token };

	return (
		<View style={styles.container}>
			<View style={styles.header}>
				<Pressable onPress={onBack}>
					<Text style={styles.link}>{`< ${room.name}`}</Text>
				</Pressable>
				<Text style={styles.title}>{title}</Text>
			</View>
			{header}
			{loading && <ActivityIndicator />}
			{!loading && messages.length === 0 && <Text style={styles.empty}>{emptyText}</Text>}
			<FlatList
				data={messages}
				keyExtractor={(m) => m._id}
				renderItem={({ item }) => (
					<MessageRow
						message={item}
						sequential={false}
						serverUrl={serverUrl}
						headers={headers}
						username={username}
						onLongPress={() => undefined}
						onToggleReaction={(message, emoji) => void toggleReaction(sdk, message, emoji, username)}
						onOpenUser={onOpenUser}
					/>
				)}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1 },
	header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 8 },
	link: { fontSize: 15, color: '#1d74f5' },
	title: { flex: 1, fontSize: 18, fontWeight: '700' },
	empty: { fontSize: 14, color: '#6c727a', textAlign: 'center', paddingVertical: 24 },
});

import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { useSDK, type RoomRef } from './sdk';

type Discussion = { _id: string; drid: string; msg: string; dcount: number; dlm?: string };

type Props = { room: RoomRef; onBack: () => void; onOpenRoom: (room: RoomRef) => void };

export function DiscussionsScreen({ room, onBack, onOpenRoom }: Props) {
	const { sdk } = useSDK();
	const [items, setItems] = useState<Discussion[]>([]);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		let live = true;
		void sdk.rest
			.get('/v1/chat.getDiscussions', { roomId: room.rid })
			.then(({ messages }) => {
				if (!live) return;
				setItems(
					messages.flatMap((m) =>
						m.drid ? [{ _id: m._id, drid: m.drid, msg: m.msg, dcount: m.dcount ?? 0, dlm: 'dlm' in m && (typeof m.dlm === 'string' || m.dlm instanceof Date) ? new Date(m.dlm).toISOString() : undefined }] : [],
					),
				);
			})
			.catch(() => undefined)
			.finally(() => live && setLoading(false));
		return () => {
			live = false;
		};
	}, [sdk, room.rid]);

	return (
		<View style={styles.container}>
			<View style={styles.header}>
				<Pressable onPress={onBack}>
					<Text style={styles.link}>{'< Back'}</Text>
				</Pressable>
				<Text style={styles.title}>Discussions</Text>
			</View>
			{loading && <ActivityIndicator />}
			<FlatList
				data={items}
				keyExtractor={(d) => d._id}
				ListEmptyComponent={loading ? undefined : <Text style={styles.empty}>No discussions</Text>}
				renderItem={({ item }) => (
					<Pressable style={styles.row} onPress={() => onOpenRoom({ rid: item.drid, t: 'p', name: item.msg })}>
						<Text style={styles.name} numberOfLines={1}>
							{item.msg}
						</Text>
						<Text style={styles.meta}>
							{item.dcount} {item.dcount === 1 ? 'reply' : 'replies'}
							{item.dlm ? ` · last reply ${new Date(item.dlm).toLocaleString()}` : ''}
						</Text>
					</Pressable>
				)}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1 },
	header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 8 },
	link: { fontSize: 15, color: '#1d74f5' },
	title: { fontSize: 18, fontWeight: '700' },
	row: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#cbced1' },
	name: { fontSize: 16, fontWeight: '600' },
	meta: { fontSize: 12, color: '#6c727a', marginTop: 2 },
	empty: { textAlign: 'center', color: '#6c727a', paddingVertical: 24 },
});

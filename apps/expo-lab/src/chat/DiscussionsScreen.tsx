import { Button } from '@rocket.chat/fuselage';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import type { RoomRef } from './sdk';
import { useTheme } from './theme';

type Discussion = { _id: string; drid: string; msg: string; dcount: number; dlm?: string };

type Props = { room: RoomRef; onBack: () => void; onOpenRoom: (room: RoomRef) => void };

export function DiscussionsScreen({ room, onBack, onOpenRoom }: Props) {
	const theme = useTheme();
	const [items, setItems] = useState<Discussion[]>([]);
	const [loading, setLoading] = useState(true);

	const getDiscussions = useEndpoint('GET', '/v1/chat.getDiscussions');

	useEffect(() => {
		let live = true;
		void getDiscussions({ roomId: room.rid })
			.then(({ messages }) => {
				if (!live) return;
				setItems(
					messages.flatMap((m) =>
						m.drid
							? [
									{
										_id: m._id,
										drid: m.drid,
										msg: m.msg,
										dcount: m.dcount ?? 0,
										dlm: 'dlm' in m && (typeof m.dlm === 'string' || m.dlm instanceof Date) ? new Date(m.dlm).toISOString() : undefined,
									},
								]
							: [],
					),
				);
			})
			.catch(() => undefined)
			.finally(() => live && setLoading(false));
		return () => {
			live = false;
		};
	}, [getDiscussions, room.rid]);

	return (
		<View style={styles.container}>
			<View style={styles.header}>
				<Button icon='arrow-back' square size='small' onPress={onBack} />
				<Text style={[styles.title, { color: theme.font.default }]}>Discussions</Text>
			</View>
			{loading && <ActivityIndicator />}
			<FlatList
				data={items}
				keyExtractor={(d) => d._id}
				ListEmptyComponent={loading ? undefined : <Text style={[styles.empty, { color: theme.font.secondaryInfo }]}>No discussions</Text>}
				renderItem={({ item }) => (
					<Pressable
						style={[styles.row, { borderBottomColor: theme.stroke.light }]}
						onPress={() => onOpenRoom({ rid: item.drid, t: 'p', name: item.msg })}
					>
						<Text style={[styles.name, { color: theme.font.default }]} numberOfLines={1}>
							{item.msg}
						</Text>
						<Text style={[styles.meta, { color: theme.font.secondaryInfo }]}>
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

	title: { fontSize: 18, fontWeight: '700' },
	row: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
	name: { fontSize: 16, fontWeight: '600' },
	meta: { fontSize: 12, marginTop: 2 },
	empty: { textAlign: 'center', paddingVertical: 24 },
});

import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppAvatar } from '../AppAvatar';
import { useSDK, userAvatarUrl, type ChatSDK, type RoomRef } from './sdk';

type Member = { _id: string; username: string; name?: string; status?: string };

const STATUS_COLOR: Record<string, string> = { online: '#2de0a5', away: '#f5b70b', busy: '#f5455c' };

async function fetchMembers(sdk: ChatSDK, room: RoomRef): Promise<Member[]> {
	const params = { roomId: room.rid, count: 100 };
	const { members } =
		room.t === 'd'
			? await sdk.rest.get('/v1/im.members', params)
			: room.t === 'p'
				? await sdk.rest.get('/v1/groups.members', params)
				: await sdk.rest.get('/v1/channels.members', params);
	return members.flatMap(({ _id, username, name, status }) => (username ? [{ _id, username, name, status }] : []));
}

type Props = { room: RoomRef; onBack: () => void; onMessage: (username: string) => void };

export function MembersScreen({ room, onBack, onMessage }: Props) {
	const { sdk, serverUrl } = useSDK();
	const [members, setMembers] = useState<Member[]>([]);

	useEffect(() => {
		let live = true;
		void fetchMembers(sdk, room)
			.then((list) => live && setMembers(list))
			.catch(() => undefined);
		return () => {
			live = false;
		};
	}, [sdk, room]);

	return (
		<View style={styles.container}>
			<View style={styles.header}>
				<Pressable onPress={onBack}>
					<Text style={styles.link}>{`< ${room.name}`}</Text>
				</Pressable>
				<Text style={styles.title}>Members</Text>
			</View>
			<FlatList
				data={members}
				keyExtractor={(m) => m._id}
				renderItem={({ item }) => (
					<Pressable onPress={() => onMessage(item.username)} style={styles.row}>
						<AppAvatar url={userAvatarUrl(serverUrl, item.username)} />
						<Text style={styles.name} numberOfLines={1}>
							{item.name || item.username}
						</Text>
						<View style={[styles.dot, { backgroundColor: STATUS_COLOR[item.status ?? ''] ?? '#9ea2a8' }]} />
						<Text style={styles.status}>{item.status ?? 'offline'}</Text>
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
	title: { flex: 1, fontSize: 18, fontWeight: '700' },
	row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
	name: { flex: 1, fontSize: 16 },
	dot: { width: 10, height: 10, borderRadius: 5 },
	status: { fontSize: 12, color: '#6c727a', minWidth: 48 },
});

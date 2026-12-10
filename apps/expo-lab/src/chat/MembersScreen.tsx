import { Button } from '@rocket.chat/fuselage';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppAvatar } from '../AppAvatar';
import { useSDK, userAvatarUrl, type RoomRef } from './sdk';

type Member = { _id: string; username: string; name?: string; status?: string };

const STATUS_COLOR: Record<string, string> = { online: '#2de0a5', away: '#f5b70b', busy: '#f5455c' };

type Props = { room: RoomRef; onBack: () => void; onMessage: (username: string) => void };

export function MembersScreen({ room, onBack, onMessage }: Props) {
	const { serverUrl, uid, token } = useSDK();
	const headers = useMemo(() => ({ 'X-User-Id': uid, 'X-Auth-Token': token }), [uid, token]);
	const [members, setMembers] = useState<Member[]>([]);

	const getImMembers = useEndpoint('GET', '/v1/im.members');
	const getGroupMembers = useEndpoint('GET', '/v1/groups.members');
	const getChannelMembers = useEndpoint('GET', '/v1/channels.members');

	useEffect(() => {
		let live = true;
		const params = { roomId: room.rid, count: 100 };
		const promise = room.t === 'd'
			? getImMembers(params)
			: room.t === 'p'
				? getGroupMembers(params)
				: getChannelMembers(params);
		void promise
			.then(({ members: list }) => {
				if (!live) return;
				setMembers(list.flatMap(({ _id, username, name, status }) => (username ? [{ _id, username, name, status }] : [])));
			})
			.catch(() => undefined);
		return () => {
			live = false;
		};
	}, [getImMembers, getGroupMembers, getChannelMembers, room]);

	return (
		<View style={styles.container}>
			<View style={styles.header}>
				<Button icon='arrow-back' square size='small' onPress={onBack} />
				<Text style={styles.title}>Members</Text>
			</View>
			<FlatList
				data={members}
				keyExtractor={(m) => m._id}
				renderItem={({ item }) => (
					<Pressable onPress={() => onMessage(item.username)} style={styles.row}>
						<AppAvatar url={userAvatarUrl(serverUrl, item.username)} headers={headers} />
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

	title: { flex: 1, fontSize: 18, fontWeight: '700' },
	row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
	name: { flex: 1, fontSize: 16 },
	dot: { width: 10, height: 10, borderRadius: 5 },
	status: { fontSize: 12, color: '#6c727a', minWidth: 48 },
});

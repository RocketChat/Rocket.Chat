import { Button } from '@rocket.chat/fuselage';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppAvatar } from '../AppAvatar';
import { useSDK, userAvatarUrl, type RoomRef } from './sdk';
import { useTheme } from './theme';

type Member = { _id: string; username: string; name?: string; status?: string };

type Props = { room: RoomRef; onBack: () => void; onMessage: (username: string) => void };

export function MembersScreen({ room, onBack, onMessage }: Props) {
	const theme = useTheme();
	const statusColor: Record<string, string> = { online: theme.statusBullet.online, away: theme.statusBullet.away, busy: theme.colors.r400 };
	const { serverUrl, uid, token } = useSDK();
	const headers = useMemo(() => ({ 'X-User-Id': uid, 'X-Auth-Token': token }), [uid, token]);
	const [members, setMembers] = useState<Member[]>([]);

	const getImMembers = useEndpoint('GET', '/v1/im.members');
	const getGroupMembers = useEndpoint('GET', '/v1/groups.members');
	const getChannelMembers = useEndpoint('GET', '/v1/channels.members');

	useEffect(() => {
		let live = true;
		const params = { roomId: room.rid, count: 100 };
		const promise = room.t === 'd' ? getImMembers(params) : room.t === 'p' ? getGroupMembers(params) : getChannelMembers(params);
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
				<Text style={[styles.title, { color: theme.font.default }]}>Members</Text>
			</View>
			<FlatList
				data={members}
				keyExtractor={(m) => m._id}
				renderItem={({ item }) => (
					<Pressable onPress={() => onMessage(item.username)} style={styles.row}>
						<AppAvatar url={userAvatarUrl(serverUrl, item.username)} headers={headers} />
						<Text style={[styles.name, { color: theme.font.default }]} numberOfLines={1}>
							{item.name || item.username}
						</Text>
						<View style={[styles.dot, { backgroundColor: statusColor[item.status ?? ''] ?? theme.font.disabled }]} />
						<Text style={[styles.status, { color: theme.font.secondaryInfo }]}>{item.status ?? 'offline'}</Text>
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
	status: { fontSize: 12, minWidth: 48 },
});

import { Button } from '@rocket.chat/fuselage';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppAvatar } from '../AppAvatar';
import { roomAvatarUrl, useSDK, type RoomRef } from './sdk';
import { useTheme } from './theme';

type Info = {
	topic?: string;
	description?: string;
	announcement?: string;
	ro?: boolean;
	usersCount?: number;
	ts?: string;
	createdBy?: string;
};

function Field({ label, value }: { label: string; value?: string }) {
	const theme = useTheme();
	if (!value) return null;
	return (
		<View style={styles.field}>
			<Text style={[styles.label, { color: theme.font.secondaryInfo }]}>{label}</Text>
			<Text style={[styles.value, { color: theme.font.default }]}>{value}</Text>
		</View>
	);
}

type Props = { room: RoomRef; onBack: () => void };

export function RoomInfoScreen({ room, onBack }: Props) {
	const theme = useTheme();
	const { serverUrl, uid, token } = useSDK();
	const headers = useMemo(() => ({ 'X-User-Id': uid, 'X-Auth-Token': token }), [uid, token]);
	const [info, setInfo] = useState<Info>({});

	const getChannelInfo = useEndpoint('GET', '/v1/channels.info');
	const getGroupInfo = useEndpoint('GET', '/v1/groups.info');

	useEffect(() => {
		if (room.t === 'd') return;
		let live = true;
		const params = { roomId: room.rid };
		const promise = room.t === 'p' ? getGroupInfo(params).then((r) => r.group) : getChannelInfo(params).then((r) => r.channel);
		void promise
			.then((channel) => {
				if (!live) return;
				setInfo({
					topic: channel.topic,
					description: channel.description,
					announcement: channel.announcement,
					ro: channel.ro,
					usersCount: channel.usersCount,
					ts: String(channel.ts),
					createdBy: channel.u?.username,
				});
			})
			.catch(() => undefined);
		return () => {
			live = false;
		};
	}, [getChannelInfo, getGroupInfo, room]);

	return (
		<View style={styles.container}>
			<View style={styles.header}>
				<Button icon='arrow-back' square size='small' onPress={onBack} />
				<Text style={[styles.title, { color: theme.font.default }]}>Room Info</Text>
			</View>
			<ScrollView>
				<View style={styles.top}>
					<AppAvatar url={roomAvatarUrl(serverUrl, room)} headers={headers} />
					<Text style={[styles.name, { color: theme.font.default }]}>{room.name}</Text>
				</View>
				<Field label='Topic' value={info.topic} />
				<Field label='Description' value={info.description} />
				<Field label='Announcement' value={info.announcement} />
				<Field label='Members' value={info.usersCount === undefined ? undefined : String(info.usersCount)} />
				<Field label='Read-only' value={info.ro === undefined ? undefined : info.ro ? 'Yes' : 'No'} />
				<Field label='Created by' value={info.createdBy} />
				<Field label='Created at' value={info.ts && new Date(info.ts).toLocaleString()} />
			</ScrollView>
		</View>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1 },
	header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 8 },

	title: { flex: 1, fontSize: 18, fontWeight: '700' },
	top: { alignItems: 'center', gap: 8, paddingVertical: 16 },
	name: { fontSize: 20, fontWeight: '700' },
	field: { paddingVertical: 8 },
	label: { fontSize: 12 },
	value: { fontSize: 16 },
});

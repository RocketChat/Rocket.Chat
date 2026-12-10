import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppAvatar } from '../AppAvatar';
import { roomAvatarUrl, useSDK, type ChatSDK, type RoomRef } from './sdk';

type Info = {
	topic?: string;
	description?: string;
	announcement?: string;
	ro?: boolean;
	usersCount?: number;
	ts?: string;
	createdBy?: string;
};

async function fetchInfo(sdk: ChatSDK, room: RoomRef): Promise<Info> {
	if (room.t === 'd') return {};
	const params = { roomId: room.rid };
	const channel =
		room.t === 'p' ? (await sdk.rest.get('/v1/groups.info', params)).group : (await sdk.rest.get('/v1/channels.info', params)).channel;
	return {
		topic: channel.topic,
		description: channel.description,
		announcement: channel.announcement,
		ro: channel.ro,
		usersCount: channel.usersCount,
		ts: String(channel.ts),
		createdBy: channel.u?.username,
	};
}

function Field({ label, value }: { label: string; value?: string }) {
	if (!value) return null;
	return (
		<View style={styles.field}>
			<Text style={styles.label}>{label}</Text>
			<Text style={styles.value}>{value}</Text>
		</View>
	);
}

type Props = { room: RoomRef; onBack: () => void };

export function RoomInfoScreen({ room, onBack }: Props) {
	const { sdk, serverUrl } = useSDK();
	const [info, setInfo] = useState<Info>({});

	useEffect(() => {
		let live = true;
		void fetchInfo(sdk, room)
			.then((next) => live && setInfo(next))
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
				<Text style={styles.title}>Room Info</Text>
			</View>
			<ScrollView>
				<View style={styles.top}>
					<AppAvatar url={roomAvatarUrl(serverUrl, room)} />
					<Text style={styles.name}>{room.name}</Text>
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
	link: { fontSize: 15, color: '#1d74f5' },
	title: { flex: 1, fontSize: 18, fontWeight: '700' },
	top: { alignItems: 'center', gap: 8, paddingVertical: 16 },
	name: { fontSize: 20, fontWeight: '700' },
	field: { paddingVertical: 8 },
	label: { fontSize: 12, color: '#6c727a' },
	value: { fontSize: 16 },
});

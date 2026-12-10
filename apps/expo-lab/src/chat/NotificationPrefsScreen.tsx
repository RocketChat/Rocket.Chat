import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { useSDK, type RoomRef } from './sdk';

type Props = { room: RoomRef; onBack: () => void };

type Prefs = { muted: boolean; favorite: boolean; hidden: boolean };

export function NotificationPrefsScreen({ room, onBack }: Props) {
	const { sdk } = useSDK();
	const [prefs, setPrefs] = useState<Prefs>();
	const [error, setError] = useState(false);

	useEffect(() => {
		let live = true;
		void sdk.rest
			.get('/v1/subscriptions.getOne', { roomId: room.rid })
			.then(({ subscription }) => live && setPrefs({ muted: !!subscription?.disableNotifications, favorite: !!subscription?.f, hidden: subscription?.open === false }))
			.catch(() => live && setError(true));
		return () => {
			live = false;
		};
	}, [sdk, room.rid]);

	const apply = (patch: Partial<Prefs>, request: Promise<unknown>) => {
		if (!prefs) return;
		const previous = prefs;
		setError(false);
		setPrefs({ ...prefs, ...patch });
		request.catch(() => {
			setPrefs(previous);
			setError(true);
		});
	};

	const setMuted = (muted: boolean) =>
		apply({ muted }, sdk.rest.post('/v1/rooms.saveNotification', { roomId: room.rid, notifications: { disableNotifications: muted ? '1' : '0' } }));
	const setFavorite = (favorite: boolean) => apply({ favorite }, sdk.rest.post('/v1/rooms.favorite', { roomId: room.rid, favorite }));
	const setHidden = (hidden: boolean) => apply({ hidden }, sdk.rest.post('/v1/rooms.hide', { roomId: room.rid }));

	return (
		<View style={styles.container}>
			<View style={styles.header}>
				<Pressable onPress={onBack}>
					<Text style={styles.link}>{'< Back'}</Text>
				</Pressable>
				<Text style={styles.title}>Notifications</Text>
			</View>
			{!prefs && !error && <ActivityIndicator />}
			{error && <Text style={styles.error}>Something went wrong</Text>}
			{prefs && (
				<>
					<View style={styles.row}>
						<Text style={styles.label}>Mute room</Text>
						<Switch value={prefs.muted} onValueChange={setMuted} />
					</View>
					<View style={styles.row}>
						<Text style={styles.label}>Favorite</Text>
						<Switch value={prefs.favorite} onValueChange={setFavorite} />
					</View>
					<View style={styles.row}>
						<Text style={styles.label}>Hide room</Text>
						<Switch value={prefs.hidden} onValueChange={setHidden} disabled={prefs.hidden} />
					</View>
				</>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1 },
	header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 8 },
	link: { fontSize: 15, color: '#1d74f5' },
	title: { fontSize: 18, fontWeight: '700' },
	row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
	label: { fontSize: 16 },
	error: { color: '#f5455c', paddingVertical: 8 },
});

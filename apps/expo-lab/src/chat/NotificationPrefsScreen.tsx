import { Button } from '@rocket.chat/fuselage';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, Text, View } from 'react-native';

import type { RoomRef } from './sdk';
import { useTheme } from './theme';

type Props = { room: RoomRef; onBack: () => void };

type Prefs = { muted: boolean; favorite: boolean; hidden: boolean };

export function NotificationPrefsScreen({ room, onBack }: Props) {
	const theme = useTheme();
	const [prefs, setPrefs] = useState<Prefs>();
	const [error, setError] = useState(false);

	const getSubscription = useEndpoint('GET', '/v1/subscriptions.getOne');
	const saveNotification = useEndpoint('POST', '/v1/rooms.saveNotification');
	const favoriteRoom = useEndpoint('POST', '/v1/rooms.favorite');
	const hideRoom = useEndpoint('POST', '/v1/rooms.hide');

	useEffect(() => {
		let live = true;
		void getSubscription({ roomId: room.rid })
			.then(
				({ subscription }) =>
					live &&
					setPrefs({ muted: !!subscription?.disableNotifications, favorite: !!subscription?.f, hidden: subscription?.open === false }),
			)
			.catch(() => live && setError(true));
		return () => {
			live = false;
		};
	}, [getSubscription, room.rid]);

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
		apply({ muted }, saveNotification({ roomId: room.rid, notifications: { disableNotifications: muted ? '1' : '0' } }));
	const setFavorite = (favorite: boolean) => apply({ favorite }, favoriteRoom({ roomId: room.rid, favorite }));
	const setHidden = (hidden: boolean) => apply({ hidden }, hideRoom({ roomId: room.rid }));

	return (
		<View style={styles.container}>
			<View style={styles.header}>
				<Button icon='arrow-back' square size='small' onPress={onBack} />
				<Text style={[styles.title, { color: theme.font.default }]}>Notifications</Text>
			</View>
			{!prefs && !error && <ActivityIndicator />}
			{error && <Text style={[styles.error, { color: theme.colors.r400 }]}>Something went wrong</Text>}
			{prefs && (
				<>
					<View style={styles.row}>
						<Text style={[styles.label, { color: theme.font.default }]}>Mute room</Text>
						<Switch value={prefs.muted} onValueChange={setMuted} />
					</View>
					<View style={styles.row}>
						<Text style={[styles.label, { color: theme.font.default }]}>Favorite</Text>
						<Switch value={prefs.favorite} onValueChange={setFavorite} />
					</View>
					<View style={styles.row}>
						<Text style={[styles.label, { color: theme.font.default }]}>Hide room</Text>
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

	title: { fontSize: 18, fontWeight: '700' },
	row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
	label: { fontSize: 16 },
	error: { paddingVertical: 8 },
});

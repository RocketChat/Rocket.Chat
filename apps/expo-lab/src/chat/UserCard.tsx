import type { IUser } from '@rocket.chat/core-typings';
import { Button } from '@rocket.chat/fuselage';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppAvatar } from '../AppAvatar';
import { useSDK, userAvatarUrl } from './sdk';
import { useTheme } from './theme';

type Props = { username: string; onClose: () => void; onMessage: (username: string) => void };

export function UserCard({ username, onClose, onMessage }: Props) {
	const theme = useTheme();
	const { serverUrl, uid, token } = useSDK();
	const headers = useMemo(() => ({ 'X-User-Id': uid, 'X-Auth-Token': token }), [uid, token]);
	const getUserInfo = useEndpoint('GET', '/v1/users.info');
	const [user, setUser] = useState<Pick<IUser, 'name' | 'username' | 'status' | 'bio'>>();

	useEffect(() => {
		let live = true;
		void getUserInfo({ username })
			.then((result) => live && setUser(result.user))
			.catch(() => undefined);
		return () => {
			live = false;
		};
	}, [getUserInfo, username]);

	return (
		<Modal transparent animationType='fade' onRequestClose={onClose}>
			<Pressable style={[styles.backdrop, { backgroundColor: theme.surface.overlay }]} onPress={onClose}>
				<Pressable style={[styles.card, { backgroundColor: theme.surface.light }]}>
					<AppAvatar url={userAvatarUrl(serverUrl, username)} size='x36' headers={headers} />
					<Text style={[styles.name, { color: theme.font.default }]}>{user?.name || username}</Text>
					<Text style={[styles.sub, { color: theme.font.secondaryInfo }]}>{`@${username}`}</Text>
					{user?.status && <Text style={[styles.sub, { color: theme.font.secondaryInfo }]}>{user.status}</Text>}
					{!!user?.bio && <Text style={[styles.bio, { color: theme.font.secondaryInfo }]}>{user.bio}</Text>}
					<View style={styles.actions}>
						<Button variant='primary' onPress={() => onMessage(username)}>
							Message
						</Button>
						<Button onPress={onClose}>Close</Button>
					</View>
				</Pressable>
			</Pressable>
		</Modal>
	);
}

const styles = StyleSheet.create({
	backdrop: { flex: 1, justifyContent: 'center', padding: 24 },
	card: { borderRadius: 8, padding: 16, gap: 6, alignItems: 'flex-start' },
	name: { fontSize: 18, fontWeight: '700' },
	sub: { fontSize: 14 },
	bio: { fontSize: 14 },
	actions: { flexDirection: 'row', gap: 8, paddingTop: 8 },
});

import type { IUser } from '@rocket.chat/core-typings';
import { Button } from '@rocket.chat/fuselage';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppAvatar } from '../AppAvatar';
import { useSDK, userAvatarUrl } from './sdk';

type Props = { username: string; onClose: () => void; onMessage: (username: string) => void };

export function UserCard({ username, onClose, onMessage }: Props) {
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
			<Pressable style={styles.backdrop} onPress={onClose}>
				<Pressable style={styles.card}>
					<AppAvatar url={userAvatarUrl(serverUrl, username)} size='x36' headers={headers} />
					<Text style={styles.name}>{user?.name || username}</Text>
					<Text style={styles.sub}>{`@${username}`}</Text>
					{user?.status && <Text style={styles.sub}>{user.status}</Text>}
					{!!user?.bio && <Text style={styles.bio}>{user.bio}</Text>}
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
	backdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.4)' },
	card: { backgroundColor: '#fff', borderRadius: 8, padding: 16, gap: 6, alignItems: 'flex-start' },
	name: { fontSize: 18, fontWeight: '700' },
	sub: { fontSize: 14, color: '#6c727a' },
	bio: { fontSize: 14 },
	actions: { flexDirection: 'row', gap: 8, paddingTop: 8 },
});

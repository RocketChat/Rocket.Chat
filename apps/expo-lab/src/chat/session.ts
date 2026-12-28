import * as SecureStore from 'expo-secure-store';

export type StoredSession = { serverUrl: string; userId: string; authToken: string };

const KEY = 'chat.session';

export const saveSession = (session: StoredSession) => SecureStore.setItemAsync(KEY, JSON.stringify(session));

export const clearSession = () => SecureStore.deleteItemAsync(KEY);

export async function loadSession(): Promise<StoredSession | undefined> {
	const raw = await SecureStore.getItemAsync(KEY);
	if (!raw) return undefined;
	try {
		const { serverUrl, userId, authToken } = JSON.parse(raw) as Partial<StoredSession>;
		return serverUrl && userId && authToken ? { serverUrl, userId, authToken } : undefined;
	} catch {
		return undefined;
	}
}

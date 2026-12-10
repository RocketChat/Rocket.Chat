import { TamaguiProvider } from '@tamagui/core';
import { useFonts } from 'expo-font';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { tamaguiConfig } from '../../../../packages/fuselage/src/tamagui.config';
import iconFont from '../../../../packages/icons/dist/font/rocketchat.ttf';
import { connect, normalizeUrl, SessionProvider, type ChatSession } from './sdk';
import { clearSession, loadSession, saveSession } from './session';

export type AuthStatus = 'restoring' | 'connecting' | 'loggedOut' | 'loggedIn';

export type TwoFactorPrompt = (method: 'totp' | 'email' | 'password') => Promise<string>;

type Auth = {
	status: AuthStatus;
	login: (serverUrl: string, user: string, password: string, askCode: TwoFactorPrompt) => Promise<void>;
	logout: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
	const auth = useContext(AuthContext);
	if (!auth) throw new Error('useAuth needs a ChatProvider');
	return auth;
}

export function ChatProvider({ children }: { children: ReactNode }) {
	const [fontsReady] = useFonts({ RocketChat: iconFont });
	const [status, setStatus] = useState<AuthStatus>('restoring');
	const [session, setSession] = useState<ChatSession | null>(null);

	useEffect(() => {
		let live = true;
		void (async () => {
			const stored = await loadSession();
			if (!stored) {
				if (live) setStatus('loggedOut');
				return;
			}
			try {
				const sdk = await connect(stored.serverUrl);
				await sdk.account.loginWithToken(stored.authToken);
				if (!live) return;
				setSession({ sdk, serverUrl: stored.serverUrl, uid: stored.userId, token: stored.authToken });
				setStatus('loggedIn');
			} catch {
				await clearSession();
				if (live) setStatus('loggedOut');
			}
		})();
		return () => {
			live = false;
		};
	}, []);

	const login = useCallback<Auth['login']>(async (serverUrl, user, password, askCode) => {
		const url = normalizeUrl(serverUrl);
		setStatus('connecting');
		try {
			let sdk: Awaited<ReturnType<typeof connect>>;
			try {
				sdk = await Promise.race([
					connect(url),
					new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`Could not connect to ${url}`)), 10_000)),
				]);
			} catch (e) {
				throw new Error(e instanceof Error ? e.message : `Could not connect to ${url}`);
			}

			sdk.rest.handleTwoFactorChallenge(({ method, invalidAttempt }) => {
				setStatus('loggedOut');
				return askCode(method).then((code) => {
					setStatus('connecting');
					return code;
				});
			});
			const { data } = await sdk.rest.post('/v1/login', { user, password });
			const { userId, authToken } = data as { userId: string; authToken: string };
			await sdk.account.loginWithToken(authToken);
			await saveSession({ serverUrl: url, userId, authToken });
			setSession({ sdk, serverUrl: url, uid: userId, token: authToken });
			setStatus('loggedIn');
		} catch (error) {
			setStatus('loggedOut');
			throw error;
		}
	}, []);

	const logout = useCallback(async () => {
		const current = session;
		setSession(null);
		setStatus('loggedOut');
		await clearSession();
		await current?.sdk.account.logout().catch(() => undefined);
		current?.sdk.connection.close();
	}, [session]);

	const auth = useMemo(() => ({ status, login, logout }), [status, login, logout]);

	if (!fontsReady) return null;

	return (
		<TamaguiProvider config={tamaguiConfig} defaultTheme='light'>
			<AuthContext.Provider value={auth}>
				<SessionProvider value={session}>{children}</SessionProvider>
			</AuthContext.Provider>
		</TamaguiProvider>
	);
}

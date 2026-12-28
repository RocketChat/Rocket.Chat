import { TamaguiProvider } from '@tamagui/core';
import { useFonts } from 'expo-font';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { connect, normalizeUrl, SessionProvider, type ChatSession } from './sdk';
import { clearSession, loadSession, saveSession } from './session';
import { tamaguiConfig } from '../../../../packages/fuselage/src/tamagui.config';
import iconFont from '../../../../packages/icons/dist/font/rocketchat.ttf';

export type AuthStatus = 'restoring' | 'connecting' | 'loggedOut' | 'loggedIn';

export type TwoFactorPrompt = (method: string) => Promise<string>;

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

async function restLogin(
	url: string,
	user: string,
	password: string,
	twoFactor?: { code: string; method: string },
): Promise<{ userId: string; authToken: string }> {
	const headers: Record<string, string> = { 'Content-Type': 'application/json' };
	if (twoFactor) {
		headers['x-2fa-code'] = twoFactor.code;
		headers['x-2fa-method'] = twoFactor.method;
	}
	const res = await fetch(`${url}/api/v1/login`, {
		method: 'POST',
		headers,
		body: JSON.stringify({ user, password }),
	});
	const json = await res.json();
	if (!res.ok) {
		const err = json.error || json.errorType || '';
		if (err === 'totp-required') {
			const method = json.details?.method || 'totp';
			throw Object.assign(new Error('totp-required'), { totpMethod: method });
		}
		if (err === 'totp-invalid') {
			const method = json.details?.method || 'totp';
			throw Object.assign(new Error('Invalid code, try again'), { totpMethod: method });
		}
		throw new Error(json.error || json.message || `Login failed (${res.status})`);
	}
	return { userId: json.data.userId, authToken: json.data.authToken };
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
			let sdk: Awaited<ReturnType<typeof connect>> | undefined;
			try {
				sdk = await connect(stored.serverUrl);
				await sdk.account.loginWithToken(stored.authToken);
				if (!live) {
					sdk.connection.close();
					return;
				}
				setSession({ sdk, serverUrl: stored.serverUrl, uid: stored.userId, token: stored.authToken });
				setStatus('loggedIn');
			} catch {
				sdk?.connection.close();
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
		let sdk: Awaited<ReturnType<typeof connect>> | undefined;
		try {
			try {
				sdk = await Promise.race([
					connect(url),
					new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`Could not connect to ${url}`)), 10_000)),
				]);
			} catch (e) {
				throw new Error(e instanceof Error ? e.message : `Could not connect to ${url}`, { cause: e });
			}

			let result: { userId: string; authToken: string };
			try {
				result = await restLogin(url, user, password);
			} catch (e: unknown) {
				const { totpMethod } = e as { totpMethod?: string };
				if (!totpMethod) throw e;

				setStatus('loggedOut');
				const code = await askCode(totpMethod);
				setStatus('connecting');
				result = await restLogin(url, user, password, { code, method: totpMethod });
			}

			await sdk.account.loginWithToken(result.authToken);
			await saveSession({ serverUrl: url, userId: result.userId, authToken: result.authToken });
			setSession({ sdk, serverUrl: url, uid: result.userId, token: result.authToken });
			setStatus('loggedIn');
		} catch (error) {
			sdk?.connection.close();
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

	const colorScheme = useColorScheme();

	if (!fontsReady) return null;

	return (
		<TamaguiProvider config={tamaguiConfig} defaultTheme={colorScheme === 'dark' ? 'dark' : 'light'}>
			<AuthContext.Provider value={auth}>
				<SessionProvider value={session}>{children}</SessionProvider>
			</AuthContext.Provider>
		</TamaguiProvider>
	);
}

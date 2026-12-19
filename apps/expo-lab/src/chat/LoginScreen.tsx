import { Button } from '@rocket.chat/fuselage';
import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth, type TwoFactorPrompt } from './ChatProvider';
import { DEFAULT_SERVER } from './sdk';
import { useTheme } from './theme';

export function LoginScreen() {
	const theme = useTheme();
	const { login } = useAuth();
	const [server, setServer] = useState(DEFAULT_SERVER);
	const [user, setUser] = useState('');
	const [password, setPassword] = useState('');
	const [code, setCode] = useState('');
	const [codeMethod, setCodeMethod] = useState<string>();
	const [error, setError] = useState<string>();
	const [busy, setBusy] = useState(false);
	const resolveCode = useRef<(code: string) => void>(undefined);

	const askCode: TwoFactorPrompt = (method) =>
		new Promise((resolve) => {
			setBusy(false);
			setCode('');
			setCodeMethod(method);
			resolveCode.current = resolve;
		});

	const submit = async () => {
		if (busy) return;
		setError(undefined);
		setBusy(true);
		try {
			await login(server, user.trim(), password, askCode);
		} catch (e: unknown) {
			setError(e instanceof Error ? e.message : 'Login failed');
		} finally {
			setBusy(false);
			setCodeMethod(undefined);
		}
	};

	const submitCode = () => {
		setBusy(true);
		resolveCode.current?.(code.trim());
		setCodeMethod(undefined);
	};

	const signInDisabled = busy || !user || !password;

	return (
		<View style={[styles.container, { backgroundColor: theme.surface.light }]}>
			<Text style={[styles.title, { color: theme.font.default }]}>Sign in</Text>
			{error ? <Text style={[styles.error, { color: theme.colors.r400 }]}>{error}</Text> : null}
			{busy ? <ActivityIndicator style={styles.spinner} /> : null}
			{codeMethod ? (
				<>
					<Text style={[styles.label, { color: theme.font.secondaryInfo }]}>
						{codeMethod === 'email' ? 'Code sent to your email' : 'Two-factor code'}
					</Text>
					<TextInput
						value={code}
						onChangeText={setCode}
						style={[styles.input, { borderColor: theme.stroke.light, color: theme.font.default }]}
						keyboardType='number-pad'
						autoFocus
						onSubmitEditing={submitCode}
					/>
					<Button variant='primary' onPress={submitCode} disabled={busy || !code.trim()}>
						Verify
					</Button>
				</>
			) : (
				<>
					<Text style={[styles.label, { color: theme.font.secondaryInfo }]}>Server</Text>
					<TextInput
						value={server}
						onChangeText={setServer}
						style={[styles.input, { borderColor: theme.stroke.light, color: theme.font.default }]}
						autoCapitalize='none'
						autoCorrect={false}
						keyboardType='url'
					/>
					<Text style={[styles.label, { color: theme.font.secondaryInfo }]}>Username or email</Text>
					<TextInput
						value={user}
						onChangeText={setUser}
						style={[styles.input, { borderColor: theme.stroke.light, color: theme.font.default }]}
						autoCapitalize='none'
						autoCorrect={false}
					/>
					<Text style={[styles.label, { color: theme.font.secondaryInfo }]}>Password</Text>
					<TextInput
						value={password}
						onChangeText={setPassword}
						style={[styles.input, { borderColor: theme.stroke.light, color: theme.font.default }]}
						secureTextEntry
						autoCapitalize='none'
						onSubmitEditing={submit}
					/>
					<Button variant='primary' onPress={submit} disabled={signInDisabled} loading={busy}>
						{busy ? 'Connecting...' : 'Sign in'}
					</Button>
				</>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1, justifyContent: 'center', gap: 8, paddingHorizontal: 24 },
	title: { fontSize: 24, fontWeight: '700', paddingBottom: 8 },
	label: { fontSize: 13 },
	input: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, marginBottom: 8 },
	error: { fontSize: 14, paddingBottom: 8 },
	spinner: { paddingVertical: 8 },
});

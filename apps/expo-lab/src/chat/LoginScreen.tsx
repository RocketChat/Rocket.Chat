import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth, type TwoFactorPrompt } from './ChatProvider';
import { DEFAULT_SERVER } from './sdk';

export function LoginScreen() {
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
			let msg = 'Login failed';
			if (e instanceof Response) {
				try {
					const body = await e.json();
					msg = body.error || body.message || `Server error (${e.status})`;
				} catch {
					msg = `Server error (${e.status})`;
				}
			} else if (e instanceof Error) {
				msg = e.message;
			} else if (e && typeof e === 'object' && 'error' in e) {
				msg = String((e as { error: unknown }).error);
			}
			setError(msg);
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

	return (
		<View style={styles.container}>
			<Text style={styles.title}>Sign in</Text>
			{error && <Text style={styles.error}>{error}</Text>}
			{busy && <ActivityIndicator style={styles.spinner} />}
			{codeMethod ? (
				<>
					<Text style={styles.label}>{codeMethod === 'email' ? 'Code sent to your email' : 'Two-factor code'}</Text>
					<TextInput
						value={code}
						onChangeText={setCode}
						style={styles.input}
						keyboardType='number-pad'
						autoFocus
						onSubmitEditing={submitCode}
					/>
					<Pressable style={styles.button} onPress={submitCode} disabled={busy || !code.trim()}>
						<Text style={styles.buttonText}>Verify</Text>
					</Pressable>
				</>
			) : (
				<>
					<Text style={styles.label}>Server</Text>
					<TextInput value={server} onChangeText={setServer} style={styles.input} autoCapitalize='none' autoCorrect={false} keyboardType='url' />
					<Text style={styles.label}>Username or email</Text>
					<TextInput value={user} onChangeText={setUser} style={styles.input} autoCapitalize='none' autoCorrect={false} />
					<Text style={styles.label}>Password</Text>
					<TextInput
						value={password}
						onChangeText={setPassword}
						style={styles.input}
						secureTextEntry
						autoCapitalize='none'
						onSubmitEditing={submit}
					/>
					<Pressable style={[styles.button, (busy || !user || !password) && styles.buttonDisabled]} onPress={submit} disabled={busy || !user || !password}>
						<Text style={styles.buttonText}>{busy ? 'Connecting...' : 'Sign in'}</Text>
					</Pressable>
				</>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1, justifyContent: 'center', gap: 8, paddingHorizontal: 8 },
	title: { fontSize: 24, fontWeight: '700', paddingBottom: 8 },
	label: { fontSize: 13, color: '#6c727a' },
	input: { borderWidth: 1, borderColor: '#cbced1', borderRadius: 4, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, marginBottom: 8 },
	error: { color: '#f5455c', fontSize: 14, paddingBottom: 8 },
	spinner: { paddingVertical: 8 },
	button: { backgroundColor: '#1d74f5', borderRadius: 4, paddingVertical: 14, alignItems: 'center' },
	buttonDisabled: { opacity: 0.5 },
	buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});

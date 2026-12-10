import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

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
		<View style={styles.container}>
			<Text style={styles.title}>Sign in</Text>
			{error ? <Text style={styles.error}>{error}</Text> : null}
			{busy ? <ActivityIndicator style={styles.spinner} /> : null}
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
					<TouchableOpacity style={styles.button} onPress={submitCode} activeOpacity={0.7} disabled={busy || !code.trim()}>
						<Text style={styles.buttonText}>Verify</Text>
					</TouchableOpacity>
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
					<TouchableOpacity
						style={[styles.button, signInDisabled && styles.buttonDisabled]}
						onPress={submit}
						activeOpacity={0.7}
						disabled={signInDisabled}
					>
						<Text style={styles.buttonText}>{busy ? 'Connecting...' : 'Sign in'}</Text>
					</TouchableOpacity>
				</>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1, justifyContent: 'center', gap: 8, paddingHorizontal: 24 },
	title: { fontSize: 24, fontWeight: '700', paddingBottom: 8 },
	label: { fontSize: 13, color: '#6c727a' },
	input: { borderWidth: 1, borderColor: '#cbced1', borderRadius: 4, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, marginBottom: 8 },
	error: { color: '#f5455c', fontSize: 14, paddingBottom: 8 },
	spinner: { paddingVertical: 8 },
	button: { backgroundColor: '#1d74f5', borderRadius: 4, paddingVertical: 14, alignItems: 'center', marginTop: 8 },
	buttonDisabled: { opacity: 0.5 },
	buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});

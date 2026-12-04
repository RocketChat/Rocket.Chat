import { Button, Field, FieldError, FieldLabel, FieldRow, PasswordInput, TextInput, ToggleSwitch, UrlInput } from '@rocket.chat/fuselage';
import { Text as RNText, TextInput as RNTextInput, View } from 'react-native';

import type { Session } from '../session';
import { codeLabels, useLogin } from '../useLogin';

// EXPO_PUBLIC_CHAT_PASSWORD=fuselage shows the Fuselage PasswordInput: it masks the text but its input collapses to the caret width (cannot be focused by a tap) and its eye has no press handler, so the default is a React Native field
const fuselagePassword = process.env.EXPO_PUBLIC_CHAT_PASSWORD === 'fuselage';

// On native the input's onChange receives the string value; on the web it receives an event
const onText = (set: (value: string) => void) => (value: unknown) => set(String(value));

export function FuselageLogin({ onSession }: { onSession: (session: Session) => void }) {
	const form = useLogin(onSession);
	const { codeRequest } = form;

	return (
		<View style={{ flex: 1, padding: 24, paddingTop: 96, gap: 12 }}>
			<Field>
				<FieldLabel>Server URL</FieldLabel>
				<FieldRow>
					<UrlInput value={form.serverUrl} onChange={onText(form.setServerUrl)} autoCapitalize='none' />
				</FieldRow>
			</Field>
			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
				<ToggleSwitch checked={form.useToken} onChange={() => form.setUseToken(!form.useToken)} aria-label='Personal access token' />
				<RNText>Personal access token</RNText>
			</View>
			<Field>
				<FieldLabel>{form.useToken ? 'User ID' : 'Username'}</FieldLabel>
				<FieldRow>
					<TextInput
						value={form.useToken ? form.userId : form.username}
						onChange={onText(form.useToken ? form.setUserId : form.setUsername)}
						autoCapitalize='none'
					/>
				</FieldRow>
			</Field>
			<Field>
				<FieldLabel>{form.useToken ? 'Token' : 'Password'}</FieldLabel>
				<FieldRow>
					{fuselagePassword ? (
						<PasswordInput value={form.secret} onChange={onText(form.setSecret)} />
					) : (
						<RNTextInput
							value={form.secret}
							onChangeText={form.setSecret}
							secureTextEntry
							autoCapitalize='none'
							autoCorrect={false}
							style={{ fontSize: 16 }}
						/>
					)}
				</FieldRow>
			</Field>
			{codeRequest && (
				<Field>
					<FieldLabel>{codeLabels[codeRequest.method] ?? 'Two-factor code'}</FieldLabel>
					<FieldRow>
						<TextInput value={form.code} onChange={onText(form.setCode)} autoCapitalize='none' />
					</FieldRow>
					{codeRequest.invalid && <FieldError>Invalid code, try again</FieldError>}
					<FieldRow>
						<Button variant='primary' onPress={form.submitCode}>
							Verify
						</Button>
						<Button onPress={form.cancelCode}>Cancel</Button>
					</FieldRow>
				</Field>
			)}
			<Button variant='primary' onPress={form.submit} disabled={form.busy}>
				{form.busy ? 'Signing in...' : 'Sign in'}
			</Button>
			{form.error && <RNText style={{ color: 'crimson' }}>{form.error}</RNText>}
		</View>
	);
}

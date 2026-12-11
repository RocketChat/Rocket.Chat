import {
	Button,
	CheckBox,
	Field,
	FieldError,
	FieldHint,
	FieldLabel,
	FieldRow,
	InputBox,
	NumberInput,
	PasswordInput,
	RadioButton,
	TextAreaInput,
	TextInput,
	ToggleSwitch,
} from '@rocket.chat/fuselage';
import { useState } from 'react';
import { Text as RNText, View } from 'react-native';

import { useTheme } from './chat/theme';

export function FormsContent() {
	const [name, setName] = useState('');
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [port, setPort] = useState('');
	const [bio, setBio] = useState('');
	const [agree, setAgree] = useState(false);
	const [notify, setNotify] = useState(true);
	const [plan, setPlan] = useState(0);
	const [submitted, setSubmitted] = useState(false);

	const theme = useTheme();
	const nameError = submitted && !name ? 'Name is required' : undefined;
	const emailError = submitted && !email ? 'Email is required' : undefined;

	return (
		<View style={{ gap: 16, paddingBottom: 64 }}>
			<Field>
				<FieldLabel>Name</FieldLabel>
				<FieldRow>
					<TextInput placeholder='Enter your name' value={name} onChange={(e) => setName(e.target.value)} error={nameError} />
				</FieldRow>
				{nameError && <FieldError>{nameError}</FieldError>}
				<FieldHint>As it appears on your badge</FieldHint>
			</Field>

			<Field>
				<FieldLabel>Email</FieldLabel>
				<FieldRow>
					<InputBox
						type='email'
						placeholder='user@example.com'
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						error={emailError}
					/>
				</FieldRow>
				{emailError && <FieldError>{emailError}</FieldError>}
			</Field>

			<Field>
				<FieldLabel>Password</FieldLabel>
				<FieldRow>
					<PasswordInput placeholder='Enter password' value={password} onChange={(e) => setPassword(e.target.value)} />
				</FieldRow>
				<FieldHint>At least 8 characters</FieldHint>
			</Field>

			<Field>
				<FieldLabel>Port number</FieldLabel>
				<FieldRow>
					<NumberInput placeholder='3000' value={port} onChange={(e) => setPort(e.target.value)} />
				</FieldRow>
			</Field>

			<Field>
				<FieldLabel>Bio</FieldLabel>
				<FieldRow>
					<TextAreaInput placeholder='Tell us about yourself' value={bio} onChange={(e) => setBio(e.target.value)} rows={3} />
				</FieldRow>
			</Field>

			<Field>
				<FieldLabel>InputBox type variants</FieldLabel>
				<View style={{ gap: 8 }}>
					<InputBox type='text' placeholder='type=text' />
					<InputBox type='email' placeholder='type=email' />
					<InputBox type='url' placeholder='type=url' />
					<InputBox type='number' placeholder='type=number' />
					<InputBox type='password' placeholder='type=password' />
					<InputBox type='textarea' placeholder='type=textarea' />
				</View>
			</Field>

			<Field>
				<FieldLabel>Disabled inputs</FieldLabel>
				<View style={{ gap: 8 }}>
					<TextInput placeholder='Disabled text' disabled />
					<TextAreaInput placeholder='Disabled textarea' disabled rows={2} />
				</View>
			</Field>

			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
				<CheckBox checked={agree} onChange={() => setAgree((v) => !v)} aria-label='I agree' />
				<RNText style={{ fontSize: 14, color: theme.font.default }}>I agree to the terms</RNText>
			</View>

			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
				<ToggleSwitch checked={notify} onChange={() => setNotify((v) => !v)} aria-label='Notifications' />
				<RNText style={{ fontSize: 14, color: theme.font.default }}>Enable notifications</RNText>
			</View>

			<Field>
				<FieldLabel>Plan</FieldLabel>
				<View style={{ gap: 8 }}>
					{['Community', 'Starter', 'Enterprise'].map((label, i) => (
						<View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
							<RadioButton checked={plan === i} onChange={() => setPlan(i)} />
							<RNText style={{ fontSize: 14, color: theme.font.default }}>{label}</RNText>
						</View>
					))}
				</View>
			</Field>

			<Button
				variant='primary'
				onPress={() => {
					setSubmitted(true);
					if (name && email) {
						setSubmitted(false);
						setName('');
						setEmail('');
						setPassword('');
						setPort('');
						setBio('');
					}
				}}
			>
				Submit
			</Button>
		</View>
	);
}

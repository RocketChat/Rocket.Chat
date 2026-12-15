import { Field, FieldDescription, FieldError, FieldLabel, FieldRow, PasswordInput } from '@rocket.chat/fuselage';
import { GenericModal } from '@rocket.chat/ui-client';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type RemoteRoomPasswordModalProps = {
	roomName: string;
	/** Joins with the password typed; rejects with the message to show under the field when the join fails */
	onJoin: (password: string) => Promise<void>;
	onClose: () => void;
};

/** Asks for the password of a room on another server, and keeps asking while the room refuses it (fmn-spiral-6 remote-rooms R10) */
const RemoteRoomPasswordModal = ({ roomName, onJoin, onClose }: RemoteRoomPasswordModalProps) => {
	const { t } = useTranslation();
	const fieldId = useId();
	const [password, setPassword] = useState('');
	const [error, setError] = useState<string>();
	const [joining, setJoining] = useState(false);

	const submit = async () => {
		if (!password || joining) {
			return;
		}
		setJoining(true);
		setError(undefined);
		try {
			await onJoin(password);
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
			setJoining(false);
		}
	};

	return (
		<GenericModal
			variant='warning'
			icon={null}
			title={t('Remote_room_password')}
			confirmText={t('Join')}
			confirmDisabled={!password}
			confirmLoading={joining}
			onCancel={onClose}
			onClose={onClose}
			onSubmit={() => void submit()}
		>
			<Field>
				<FieldLabel htmlFor={fieldId}>{t('Password')}</FieldLabel>
				<FieldDescription id={`${fieldId}-description`}>{t('Remote_room_password_description', { roomName })}</FieldDescription>
				<FieldRow>
					<PasswordInput
						id={fieldId}
						value={password}
						autoFocus
						autoComplete='off'
						aria-describedby={`${fieldId}-description${error ? ` ${fieldId}-error` : ''}`}
						aria-invalid={!!error}
						onChange={(event) => setPassword(event.currentTarget.value)}
					/>
				</FieldRow>
				{error && (
					<FieldError id={`${fieldId}-error`} role='alert'>
						{error}
					</FieldError>
				)}
			</Field>
		</GenericModal>
	);
};

export default RemoteRoomPasswordModal;

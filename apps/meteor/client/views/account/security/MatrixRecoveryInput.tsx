import { Button, ButtonGroup, Field, FieldHint, FieldLabel, FieldRow, PasswordInput } from '@rocket.chat/fuselage';
import { useSetting } from '@rocket.chat/ui-contexts';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type MatrixRecoveryInputProps = {
	disabled?: boolean;
	checkOnly?: boolean;
	onRecover: (key: string) => Promise<void>;
};

const MatrixRecoveryInput = ({ disabled, checkOnly, onRecover }: MatrixRecoveryInputProps) => {
	const { t } = useTranslation();
	const nativeEnabled = useSetting('E2E_Enable', true);
	const hint = nativeEnabled ? 'Federation_Matrix_Recovery_hint' : 'Federation_Matrix_Recovery_hint_without_native';
	const id = useId();
	const [key, setKey] = useState('');
	const savedKey = key.trim();
	const submit = () => {
		if (disabled || !savedKey) return;
		setKey('');
		void onRecover(savedKey);
	};

	return (
		<Field>
			<FieldLabel htmlFor={id}>{t('Federation_Matrix_Recovery_key')}</FieldLabel>
			<FieldRow>
				<PasswordInput
					id={id}
					data-testid='matrix-recovery-input'
					value={key}
					onChange={(event) => setKey(event.currentTarget.value)}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
						event.preventDefault();
						event.stopPropagation();
						if (!event.repeat) submit();
					}}
					autoComplete='off'
					spellCheck={false}
					aria-describedby={`${id}-hint`}
				/>
			</FieldRow>
			<FieldHint id={`${id}-hint`}>{checkOnly ? t('Federation_Matrix_Logout_check_hint') : t(hint)}</FieldHint>
			<ButtonGroup>
				<Button
					variant='primary'
					data-testid={checkOnly ? 'matrix-logout-check' : undefined}
					disabled={disabled || !savedKey}
					onPress={submit}
				>
					{checkOnly ? t('Federation_Matrix_Logout_check') : t('Federation_Matrix_Recover_device')}
				</Button>
			</ButtonGroup>
		</Field>
	);
};

export default MatrixRecoveryInput;

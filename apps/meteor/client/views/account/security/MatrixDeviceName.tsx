import { Button, ButtonGroup, Field, FieldError, FieldLabel, FieldRow, TextInput } from '@rocket.chat/fuselage';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

type MatrixDeviceNameProps = {
	name?: string;
	onSave: (name: string) => Promise<void>;
};

const MatrixDeviceName = ({ name, onSave }: MatrixDeviceNameProps) => {
	const { t } = useTranslation();
	const id = useId();
	const [draft, setDraft] = useState<string>();
	const [saving, setSaving] = useState(false);
	const [failed, setFailed] = useState(false);

	if (draft === undefined) {
		return (
			<ButtonGroup>
				<Button size='small' icon='edit' onPress={() => setDraft(name ?? '')}>
					{t('Federation_Matrix_Rename_device')}
				</Button>
			</ButtonGroup>
		);
	}

	const value = draft.trim();
	const save = async () => {
		setSaving(true);
		try {
			await onSave(value);
			setDraft(undefined);
		} catch {
			setFailed(true);
		} finally {
			setSaving(false);
		}
	};

	return (
		<Field>
			<FieldLabel htmlFor={id}>{t('Federation_Matrix_Device_name')}</FieldLabel>
			<FieldRow>
				<TextInput
					id={id}
					value={draft}
					maxLength={100}
					disabled={saving}
					onChange={(event) => {
						setDraft(event.currentTarget.value);
						setFailed(false);
					}}
					aria-invalid={failed}
					aria-describedby={failed ? `${id}-error` : undefined}
				/>
			</FieldRow>
			{failed && <FieldError id={`${id}-error`}>{t('Federation_Matrix_Device_name_error')}</FieldError>}
			<ButtonGroup>
				<Button
					size='small'
					disabled={saving}
					onPress={() => {
						setDraft(undefined);
						setFailed(false);
					}}
				>
					{t('Cancel')}
				</Button>
				<Button size='small' variant='primary' loading={saving} disabled={saving || !value || value === name} onPress={save}>
					{t('Save')}
				</Button>
			</ButtonGroup>
		</Field>
	);
};

export default MatrixDeviceName;

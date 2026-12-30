import { Button, Callout, Text } from '@rocket.chat/fuselage';
import { CopyableCode } from '@rocket.chat/ui-client';
import { useSetting } from '@rocket.chat/ui-contexts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import EncryptionDialog from '../layout/EncryptionDialog.js';

export type MatrixRecoveryKeyProps = {
	recoveryKey: string;
	offline?: boolean;
	replacement?: { commit: () => Promise<void>; cancel: () => Promise<void> };
	onDismiss: () => void;
	onSaved: () => void;
};

const MatrixRecoveryKey = ({ recoveryKey, onDismiss, onSaved, offline, replacement }: MatrixRecoveryKeyProps) => {
	const { t } = useTranslation();
	const nativeEnabled = useSetting('E2E_Enable', true);
	const [activating, setActivating] = useState(false);
	const warning = offline && (
		<Callout type='warning' data-testid='matrix-devices-offline'>
			{t('Federation_Matrix_Device_error')}
		</Callout>
	);

	if (replacement && activating) {
		return (
			<EncryptionDialog
				key='activate'
				title={t('Federation_Matrix_Rotation_activate_title')}
				variant='danger'
				onClose={() => setActivating(false)}
				cancel={<Button onPress={() => setActivating(false)}>{t('Back')}</Button>}
				actions={
					<Button variant='danger' disabled={offline} data-testid='matrix-commit-rotation' onPress={replacement.commit}>
						{t('Federation_Matrix_Rotation_activate')}
					</Button>
				}
			>
				{warning}
				<Text>{t('Federation_Matrix_Rotation_activate_warning')}</Text>
			</EncryptionDialog>
		);
	}

	const content = (
		<>
			{warning}
			<Callout type='warning'>{replacement ? t('Federation_Matrix_Replacement_warning') : t('Federation_Matrix_Recovery_warning')}</Callout>
			{nativeEnabled && <Text>{t('Federation_Matrix_Recovery_distinct')}</Text>}
			<CopyableCode data-testid='matrix-recovery-key' label={t('Federation_Matrix_Recovery_key')} code={recoveryKey} />
		</>
	);

	return (
		<EncryptionDialog
			title={replacement ? t('Federation_Matrix_Replacement_title') : t('Federation_Matrix_Recovery_save_title')}
			variant='warning'
			onClose={onDismiss}
			cancel={
				replacement ? (
					<Button disabled={offline} data-testid='matrix-cancel-rotation' onPress={replacement.cancel}>
						{t('Federation_Matrix_Cancel_rotation')}
					</Button>
				) : (
					<Button onPress={onDismiss}>{t('Do_It_Later')}</Button>
				)
			}
			actions={
				replacement ? (
					<Button disabled={offline} variant='primary' onPress={() => setActivating(true)}>
						{t('Federation_Matrix_Confirm_saved_key')}
					</Button>
				) : (
					<Button variant='primary' disabled={offline} onPress={onSaved}>
						{t('Federation_Matrix_Recovery_saved')}
					</Button>
				)
			}
		>
			{content}
		</EncryptionDialog>
	);
};

export default MatrixRecoveryKey;

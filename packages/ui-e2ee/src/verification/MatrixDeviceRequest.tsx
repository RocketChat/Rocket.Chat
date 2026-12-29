import { Button, Callout, Icon, LinkButton, Stack, Text } from '@rocket.chat/fuselage';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import MatrixRecoveryDialog from '../recovery/MatrixRecoveryDialog.js';

type MatrixDeviceRequestProps = {
	label: string;
	busy: boolean;
	onCancel: () => void;
};

const MatrixDeviceRequest = ({ label, busy, onCancel }: MatrixDeviceRequestProps) => {
	const { t } = useTranslation();
	const [help, setHelp] = useState(false);
	const cancel = () => {
		if (!busy) onCancel();
	};
	return (
		<MatrixRecoveryDialog
			title={t('Federation_Matrix_Access_browser')}
			onClose={cancel}
			cancel={
				<Button data-testid='matrix-verify-cancel' disabled={busy} onPress={cancel}>
					{t('Federation_Matrix_Access_cancel_request')}
				</Button>
			}
		>
			<Stack align='center' gap='x16'>
				<Stack direction='row' align='center' gap='x12'>
					<Icon name='desktop' size='x32' color='info' />
					<Icon name='arrow-right' size='x20' color='secondary-info' />
					<Icon name='desktop' size='x32' color='info' />
				</Stack>
				<Stack align='center' gap='x8'>
					<Text role='status' fontScale='h4'>
						{t('Federation_Matrix_Access_waiting')}
					</Text>
					<Text color='secondary-info'>{t('Federation_Matrix_Access_accept_on')}</Text>
					<Text fontScale='p2m' breakWords>
						{label}
					</Text>
				</Stack>
				<Text>
					<LinkButton aria-expanded={help} onPress={() => setHelp(!help)}>
						{help ? t('Federation_Matrix_Access_hide_instructions') : t('Federation_Matrix_Access_missing_request')}
					</LinkButton>
				</Text>
			</Stack>
			{help && <Callout type='info'>{t('Federation_Matrix_Access_other_hint')}</Callout>}
		</MatrixRecoveryDialog>
	);
};

export default MatrixDeviceRequest;

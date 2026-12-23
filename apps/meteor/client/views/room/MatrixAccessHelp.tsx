import { Button, Callout, CheckBox, Label, LinkButton, Stack, Text } from '@rocket.chat/fuselage';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import MatrixRecoveryDialog from '../account/security/MatrixRecoveryDialog';
import MatrixAccessChoice from './MatrixAccessChoice';

type MatrixAccessHelpProps = {
	initialStep: 'help' | 'find';
	onVerify?: () => void;
	onRecover?: () => void;
	onReset: () => void;
	onClose: () => void;
};

const MatrixAccessHelp = ({ initialStep, onVerify, onRecover, onReset, onClose }: MatrixAccessHelpProps) => {
	const { t } = useTranslation();
	const id = useId();
	const [step, setStep] = useState<'help' | 'find' | 'reset'>(initialStep);
	const [acknowledged, setAcknowledged] = useState(false);
	const back = <Button onPress={() => setStep('help')}>{t('Back')}</Button>;

	if (step === 'reset') {
		return (
			<MatrixRecoveryDialog
				variant='danger'
				title={t('Federation_Matrix_Access_reset')}
				onClose={onClose}
				cancel={back}
				actions={
					<Button variant='danger' disabled={!acknowledged} onPress={onReset}>
						{t('Federation_Matrix_Reset_identity_confirm')}
					</Button>
				}
			>
				<Text>{t('Federation_Matrix_Access_keep')}</Text>
				<Callout type='danger'>{t('Federation_Matrix_Reset_warning')}</Callout>
				<Text>{t('Federation_Matrix_Access_reverify')}</Text>
				<Stack direction='row' align='center' gap='x8'>
					<CheckBox id={id} checked={acknowledged} onChange={() => setAcknowledged(!acknowledged)} />
					<Label htmlFor={id}>{t('Federation_Matrix_Access_acknowledge')}</Label>
				</Stack>
			</MatrixRecoveryDialog>
		);
	}

	if (step === 'find' && onRecover) {
		return (
			<MatrixRecoveryDialog
				title={t('Federation_Matrix_Access_find_title')}
				onClose={onClose}
				cancel={back}
				actions={
					<Button variant='primary' onPress={onRecover}>
						{t('Federation_Matrix_Access_found')}
					</Button>
				}
			>
				<Text>{t('Federation_Matrix_Access_find_hint')}</Text>
				{onVerify && (
					<Text>
						<LinkButton onPress={onVerify}>{t('Federation_Matrix_Access_use_device')}</LinkButton>
					</Text>
				)}
			</MatrixRecoveryDialog>
		);
	}

	return (
		<MatrixRecoveryDialog title={t('Federation_Matrix_Access_help_title')} onClose={onClose}>
			<Text>{onVerify || onRecover ? t('Federation_Matrix_Access_help_intro') : t('Federation_Matrix_Access_help_none')}</Text>
			<Stack>
				{onVerify && (
					<MatrixAccessChoice
						icon='desktop'
						title={t('Federation_Matrix_Access_help_device')}
						description={t('Federation_Matrix_Access_help_device_description')}
						onSelect={onVerify}
					/>
				)}
				{onRecover && (
					<MatrixAccessChoice
						icon='key'
						title={t('Federation_Matrix_Access_find')}
						description={t('Federation_Matrix_Access_find_description')}
						onSelect={() => setStep('find')}
					/>
				)}
				<MatrixAccessChoice
					icon='warning'
					title={onVerify && onRecover ? t('Federation_Matrix_Access_lost_both') : t('Federation_Matrix_Access_no_access')}
					description={t('Federation_Matrix_Access_reset_description')}
					onSelect={() => {
						setAcknowledged(false);
						setStep('reset');
					}}
				/>
			</Stack>
		</MatrixRecoveryDialog>
	);
};

export default MatrixAccessHelp;

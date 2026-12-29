import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import {
	Button,
	Callout,
	LinkButton,
	Stack,
	States,
	StatesAction,
	StatesActions,
	StatesIcon,
	StatesSubtitle,
	StatesTitle,
	Text,
} from '@rocket.chat/fuselage';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useMatrixClient } from '../client/MatrixClientContext.js';
import MatrixAccessLayout from '../layout/MatrixAccessLayout.js';
import MatrixRecoveryDialog from '../recovery/MatrixRecoveryDialog.js';
import MatrixRecoveryStep from '../recovery/MatrixRecoveryStep.js';
import MatrixAccessHelp from './MatrixAccessHelp.js';
import MatrixRoomVerification from './MatrixRoomVerification.js';

type MatrixRoomAccessProps = { list: MatrixDeviceList; active: boolean; refresh: () => void; children?: ReactNode };
type Step = 'verify' | 'restore' | 'help' | 'find' | 'resetting' | 'failed' | 'ready' | 'setup';

const MatrixRoomAccess = ({ list, active, refresh, children }: MatrixRoomAccessProps) => {
	const { t } = useTranslation();
	const { resetMatrixIdentity } = useMatrixClient();
	const [step, setStep] = useState<Step>();
	const close = () => setStep(undefined);
	const done = () => {
		close();
		refresh();
	};
	const reset = async () => {
		// Leave the modal region to Rocket.Chat's reauthentication prompt.
		setStep('resetting');
		try {
			await resetMatrixIdentity();
			setStep('ready');
		} catch {
			setStep('failed');
		}
		refresh();
	};

	// Device approval can arrive before this browser finishes the verification exchange.
	if (active && step !== 'verify') {
		return (
			<>
				{children}
				{step === 'ready' && !list.recoveryEnabled && (
					<MatrixRecoveryDialog
						title={t('Federation_Matrix_Access_ready')}
						onClose={close}
						cancel={<Button onPress={close}>{t('Do_It_Later')}</Button>}
						actions={
							<Button variant='primary' onPress={() => setStep('setup')}>
								{t('Federation_Matrix_Setup_recovery')}
							</Button>
						}
					>
						<Text>{t('Federation_Matrix_Access_fresh_start')}</Text>
					</MatrixRecoveryDialog>
				)}
				{step === 'setup' && <MatrixRecoveryStep action='setup' onClose={close} onDone={done} />}
			</>
		);
	}

	if (step === 'resetting' || step === 'ready') {
		return (
			<MatrixAccessLayout>
				<Text role='status'>{t('Loading')}</Text>
			</MatrixAccessLayout>
		);
	}

	const canVerify = list.devices.some(({ status }) => status === 'active');
	const canRecover = list.recoveryEnabled;
	const verify = () => setStep('verify');
	const recover = () => setStep('restore');

	let dialog: ReactNode;
	if (step === 'verify' && canVerify) {
		dialog = (
			<MatrixRoomVerification
				list={list}
				approved={active}
				onClose={close}
				onRefresh={refresh}
				onHelp={() => setStep('help')}
				onRecover={canRecover ? recover : undefined}
			/>
		);
	} else if (step === 'restore' && canRecover) {
		dialog = <MatrixRecoveryStep action='restore' onClose={close} onDone={done} onFindKey={() => setStep('find')} />;
	} else if (step === 'help' || step === 'find') {
		dialog = (
			<MatrixAccessHelp
				initialStep={step}
				onVerify={canVerify ? verify : undefined}
				onRecover={canRecover ? recover : undefined}
				onReset={reset}
				onClose={close}
			/>
		);
	}

	return (
		<MatrixAccessLayout dialog={dialog}>
			<States>
				<StatesIcon name='key' variation='primary' />
				<StatesTitle>{t('Federation_Matrix_Access_browser')}</StatesTitle>
				<StatesSubtitle>{t('Federation_Matrix_Access_intro')}</StatesSubtitle>
				{step === 'failed' && <Callout type='danger'>{t('Federation_Matrix_Reset_error')}</Callout>}
				<Stack gap='x16' align='center'>
					{(canVerify || canRecover) && (
						<StatesActions wrap align='center'>
							{canVerify && <StatesAction onPress={verify}>{t('Federation_Matrix_Access_another')}</StatesAction>}
							{canRecover && (
								<StatesAction variant={canVerify ? 'secondary' : 'primary'} onPress={recover}>
									{t('Federation_Matrix_Access_key')}
								</StatesAction>
							)}
						</StatesActions>
					)}
					<Text>
						<LinkButton onPress={() => setStep('help')}>{t('Federation_Matrix_Access_help')}</LinkButton>
					</Text>
				</Stack>
			</States>
		</MatrixAccessLayout>
	);
};

export default MatrixRoomAccess;

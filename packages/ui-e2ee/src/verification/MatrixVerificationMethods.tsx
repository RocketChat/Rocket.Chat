import type { VerificationState } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { Button, ButtonGroup, Field, FieldHint, FieldLabel, FieldRow, Text } from '@rocket.chat/fuselage';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { MatrixVerificationIntent } from './useMatrixVerification.js';

type MatrixVerificationMethodsProps = {
	state: VerificationState;
	flowId: string;
	busy: boolean;
	inRoom: boolean;
	imageError?: boolean;
	run: (action: MatrixVerificationIntent) => void;
};

const MatrixVerificationMethods = ({ state, flowId, busy, inRoom, run, imageError }: MatrixVerificationMethodsProps) => {
	const { t } = useTranslation();
	const id = useId();
	const [expanded, setExpanded] = useState(false);
	const [image, setImage] = useState<File>();
	const show = !inRoom && state.canShowQr && typeof HTMLCanvasElement !== 'undefined';
	const scan = !inRoom && state.canScanQr && typeof createImageBitmap === 'function' && typeof OffscreenCanvas === 'function';
	const qr = show || scan;

	if (!expanded || !qr) {
		return (
			<>
				{state.canSas !== false && <Text>{t('Federation_Matrix_Verify_ready')}</Text>}
				<ButtonGroup wrap>
					{state.canSas !== false && (
						<Button variant='primary' disabled={busy} data-testid='matrix-verify-sas' onPress={() => run({ type: 'sas', flowId })}>
							{t('Federation_Matrix_Verify_sas')}
						</Button>
					)}
					{qr && (
						<Button data-testid='matrix-verify-use-qr' disabled={busy} onPress={() => setExpanded(true)}>
							{t('Federation_Matrix_Verify_use_qr')}
						</Button>
					)}
				</ButtonGroup>
				{!qr && state.canSas === false && <Text>{t('Federation_Matrix_Verify_no_method')}</Text>}
			</>
		);
	}

	return (
		<>
			<ButtonGroup>
				<Button
					disabled={busy}
					onPress={() => {
						setImage(undefined);
						setExpanded(false);
					}}
				>
					{t('Back')}
				</Button>
			</ButtonGroup>
			<FieldHint>{t('Federation_Matrix_Verify_scan_hint')}</FieldHint>
			{show && (
				<ButtonGroup>
					<Button disabled={busy} data-testid='matrix-verify-show' onPress={() => run({ type: 'show', flowId })}>
						{t('Federation_Matrix_Verify_show')}
					</Button>
				</ButtonGroup>
			)}
			{scan && (
				<Field>
					<FieldLabel htmlFor={id}>{t('Federation_Matrix_Verify_scan')}</FieldLabel>
					<FieldRow>
						<input
							id={id}
							data-testid='matrix-verify-scan'
							type='file'
							accept='image/*'
							disabled={busy}
							onChange={({ currentTarget }) => setImage(currentTarget.files?.[0])}
						/>
					</FieldRow>
					{image && imageError && (
						<Text role='alert' data-testid='matrix-verify-error'>
							{t('Federation_Matrix_Verify_image_error')}
						</Text>
					)}
					{image && (
						<ButtonGroup>
							<Button disabled={busy} data-testid='matrix-verify-approve-scan' onPress={() => run({ type: 'file', file: image, flowId })}>
								{t('Federation_Matrix_Verify_approve_scan')}
							</Button>
						</ButtonGroup>
					)}
				</Field>
			)}
		</>
	);
};

export default MatrixVerificationMethods;

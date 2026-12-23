import { Button, ButtonGroup, Field, FieldLabel, FieldRow, Text, TextInput } from '@rocket.chat/fuselage';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

export type MatrixVerificationTargetProps = {
	peer?: string;
	own: boolean;
	busy: boolean;
	onBack?: () => void;
	onRefresh?: () => void;
};

const MatrixVerificationTarget = ({ peer, own, busy, onBack, onRefresh }: MatrixVerificationTargetProps) => {
	const { t } = useTranslation();
	const id = useId();

	return (
		<Field>
			{peer && (
				<>
					<FieldLabel htmlFor={id}>{t('Federation_Matrix_Verify_peer')}</FieldLabel>
					<FieldRow>
						<TextInput id={id} data-testid='matrix-verify-peer' value={peer} disabled autoComplete='off' />
					</FieldRow>
				</>
			)}
			{own && onBack && <Text>{t('Federation_Matrix_Verify_own_device')}</Text>}
			{(onBack || onRefresh) && (
				<ButtonGroup wrap>
					{onBack && (
						<Button disabled={busy} onPress={onBack}>
							{t('Back')}
						</Button>
					)}
					{onRefresh && (
						<Button disabled={busy} onPress={onRefresh}>
							{t('Refresh')}
						</Button>
					)}
				</ButtonGroup>
			)}
		</Field>
	);
};

export default MatrixVerificationTarget;

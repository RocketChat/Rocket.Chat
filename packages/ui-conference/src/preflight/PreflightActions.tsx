import { Button, ButtonGroup } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

export type PreflightActionsProps = {
	confirmLabel: string;
	/** Whether the call being confirmed is on its way. */
	confirming: boolean;
	onCancel: () => void;
};

/** Entering the call, or walking away from it. */
const PreflightActions = ({ confirmLabel, confirming, onCancel }: PreflightActionsProps) => {
	const { t } = useTranslation();

	return (
		<ButtonGroup vertical stretch>
			<Button type='submit' variant='primary' loading={confirming}>
				{confirmLabel}
			</Button>
			{/* Not while the call is being created: that would leave a conference nobody has entered. */}
			<Button type='button' disabled={confirming} onClick={onCancel}>
				{t('Cancel')}
			</Button>
		</ButtonGroup>
	);
};

export default PreflightActions;

import { Box, CheckBox, Field, FieldLabel, FieldRow } from '@rocket.chat/fuselage';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

export type PreflightRingChoiceProps = {
	ring: boolean;
	onToggle: () => void;
};

/** Whether starting the call rings the people it is with. */
const PreflightRingChoice = ({ ring, onToggle }: PreflightRingChoiceProps) => {
	const { t } = useTranslation();
	const ringId = useId();

	return (
		<Field>
			<FieldRow>
				<Box display='flex' alignItems='center' justifyContent='center' gap='x8' flexGrow={1}>
					<CheckBox id={ringId} checked={ring} onChange={onToggle} />
					<FieldLabel htmlFor={ringId}>{t('Ring_people')}</FieldLabel>
				</Box>
			</FieldRow>
		</Field>
	);
};

export default PreflightRingChoice;

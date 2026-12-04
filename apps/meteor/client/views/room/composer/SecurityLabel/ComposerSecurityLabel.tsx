import { useSetModal } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import SecurityLabelPickerModal from './SecurityLabelPickerModal';
import type { ComposerSecurityLabel as ComposerSecurityLabelState } from './useComposerSecurityLabel';
import { SecurityLabelButton, useSecurityLabelDescription } from '../../../../components/ABAC/SecurityLabels';
import { chooseSecurityLabel } from '../../../../lib/chats/securityLabelChoices';

type ComposerSecurityLabelProps = {
	rid: string;
	state: ComposerSecurityLabelState;
	disabled?: boolean;
};

/**
 * The security label of the next message, in the composer: its short marking, which opens the picker.
 */
const ComposerSecurityLabel = ({ rid, state, disabled }: ComposerSecurityLabelProps) => {
	const { t } = useTranslation();
	const setModal = useSetModal();
	const { label, defaultLabel, options } = state;
	const { data: description } = useSecurityLabelDescription(label);
	const marking = label && description?.portionMarking;

	const openPicker = () => {
		if (!options) {
			return;
		}
		const close = () => setModal(null);
		setModal(
			<SecurityLabelPickerModal
				options={options}
				label={label}
				defaultLabel={defaultLabel}
				onDone={(picked) => {
					chooseSecurityLabel(rid, picked);
					close();
				}}
				onClose={close}
			/>,
		);
	};

	return (
		<SecurityLabelButton
			text={marking ? marking.text : t('ABAC_Select_Label')}
			color={marking ? marking.bgcolor : undefined}
			label={t('ABAC_Security_Label')}
			disabled={disabled || !options}
			onClick={openPicker}
		/>
	);
};

export default ComposerSecurityLabel;

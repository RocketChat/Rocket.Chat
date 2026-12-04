import type { ISecurityLabel, SecurityLabelOptions } from '@rocket.chat/core-typings';
import {
	Button,
	Modal,
	ModalClose,
	ModalContent,
	ModalFooter,
	ModalFooterAnnotation,
	ModalFooterControllers,
	ModalHeader,
	ModalTitle,
	Stack,
	Text,
} from '@rocket.chat/fuselage';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
	NO_CLASSIFICATION,
	SecurityLabelFields,
	toSecurityLabel,
	toSecurityLabelFieldsValue,
} from '../../../../components/ABAC/SecurityLabels';

type SecurityLabelPickerModalProps = {
	options: SecurityLabelOptions;
	/** The label the composer shows now */
	label?: ISecurityLabel;
	/** The label a message gets without a pick, which Reset goes back to */
	defaultLabel?: ISecurityLabel;
	/** Called with the picked label, or with nothing to go back to the default */
	onDone: (label: ISecurityLabel | undefined) => void;
	onClose: () => void;
};

/**
 * Lets a sender pick the security label of their next messages, from what they and the room are cleared for.
 */
const SecurityLabelPickerModal = ({ options, label, defaultLabel, onDone, onClose }: SecurityLabelPickerModalProps) => {
	const { t } = useTranslation();
	const [value, setValue] = useState(() => toSecurityLabelFieldsValue(label, options));
	const [isDefault, setIsDefault] = useState(false);

	const handleReset = () => {
		setValue(toSecurityLabelFieldsValue(defaultLabel, options));
		setIsDefault(true);
	};

	const titleId = useId();
	const canPick = value.classification !== NO_CLASSIFICATION || isDefault;

	return (
		<Modal aria-labelledby={titleId}>
			<ModalHeader>
				<ModalTitle id={titleId}>{t('ABAC_Security_Label')}</ModalTitle>
				<ModalClose aria-label={t('Close')} onClick={onClose} />
			</ModalHeader>
			<ModalContent>
				<Stack gap='x16'>
					<Text is='p' fontScale='c1' color='default'>
						{t('ABAC_Security_Label_Picker_Description')}
					</Text>
					<SecurityLabelFields
						options={options}
						value={value}
						onChange={(next) => {
							setValue(next);
							setIsDefault(false);
						}}
					/>
				</Stack>
			</ModalContent>
			<ModalFooter justify='space-between'>
				<ModalFooterAnnotation>{t('ABAC_Security_Label_Permanent')}</ModalFooterAnnotation>
				<ModalFooterControllers>
					<Button variant='secondary' onClick={handleReset}>
						{t('Reset')}
					</Button>
					<Button variant='primary' disabled={!canPick} onClick={() => onDone(isDefault ? undefined : toSecurityLabel(value, options))}>
						{t('Done')}
					</Button>
				</ModalFooterControllers>
			</ModalFooter>
		</Modal>
	);
};

export default SecurityLabelPickerModal;

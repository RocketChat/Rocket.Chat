import {
	Modal,
	ModalClose,
	ModalContent,
	ModalFooter,
	ModalFooterControllers,
	ModalHeader,
	ModalTitle,
	Button,
	Stack,
} from '@rocket.chat/fuselage';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import BackgroundEffectPicker from './BackgroundEffectPicker.js';
import BackgroundEffectsSwitch from './BackgroundEffectsSwitch.js';
import PreviewFrame from './layout/PreviewFrame.js';
import PreflightPreview from '../preflight/PreflightPreview.js';

export type BackgroundEffectsModalProps = { onClose: () => void };

/** The backgrounds panel as a dialog, for the preflight. */
const BackgroundEffectsModal = ({ onClose }: BackgroundEffectsModalProps) => {
	const { t } = useTranslation();
	const titleId = useId();

	return (
		<Modal aria-labelledby={titleId}>
			<ModalHeader>
				<ModalTitle id={titleId}>{t('Backgrounds')}</ModalTitle>
				<ModalClose onClick={onClose} />
			</ModalHeader>
			<ModalContent>
				<Stack gap='x16'>
					<PreviewFrame>
						<PreflightPreview />
					</PreviewFrame>
					<BackgroundEffectsSwitch />
					<BackgroundEffectPicker />
				</Stack>
			</ModalContent>
			<ModalFooter>
				<ModalFooterControllers>
					<Button variant='primary' onClick={onClose}>
						{t('Done')}
					</Button>
				</ModalFooterControllers>
			</ModalFooter>
		</Modal>
	);
};

export default BackgroundEffectsModal;

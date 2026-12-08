import { FocusScope } from '@react-aria/focus';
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
import { ModalBackdrop } from '@rocket.chat/ui-client';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import BackgroundEffectPicker from './BackgroundEffectPicker.js';
import BackgroundEffectsSwitch from './BackgroundEffectsSwitch.js';
import PreviewFrame from './layout/PreviewFrame.js';
import PreflightPreview from '../preflight/PreflightPreview.js';

export type BackgroundEffectsModalProps = { onClose: () => void };

/** Rendered in place rather than in the modal region, which is outside the preflight's media providers, so it holds the focus itself. */
const BackgroundEffectsModal = ({ onClose }: BackgroundEffectsModalProps) => {
	const { t } = useTranslation();
	const titleId = useId();

	return (
		<ModalBackdrop onDismiss={onClose}>
			<FocusScope contain restoreFocus autoFocus>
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
			</FocusScope>
		</ModalBackdrop>
	);
};

export default BackgroundEffectsModal;

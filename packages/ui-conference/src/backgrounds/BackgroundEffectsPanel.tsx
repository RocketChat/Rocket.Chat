import { ContextualbarScrollableContent } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import BackgroundEffectPicker from './BackgroundEffectPicker.js';
import CallPanelHeader from '../components/CallPanelHeader.js';

export type BackgroundEffectsPanelProps = { onClose: () => void };

const BackgroundEffectsPanel = ({ onClose }: BackgroundEffectsPanelProps) => {
	const { t } = useTranslation();

	return (
		<>
			<CallPanelHeader title={t('Backgrounds')} onClose={onClose} />
			<ContextualbarScrollableContent>
				<BackgroundEffectPicker />
			</ContextualbarScrollableContent>
		</>
	);
};

export default BackgroundEffectsPanel;

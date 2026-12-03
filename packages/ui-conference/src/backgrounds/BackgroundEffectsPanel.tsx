import { ContextualbarScrollableContent } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import BackgroundEffectPicker from './BackgroundEffectPicker.js';
import BackgroundEffectsSwitch from './BackgroundEffectsSwitch.js';
import SelfPreview from './SelfPreview.js';
import EffectsPanelPreview from './layout/EffectsPanelPreview.js';
import PreviewFrame from './layout/PreviewFrame.js';
import CallPanelHeader from '../components/CallPanelHeader.js';

export type BackgroundEffectsPanelProps = { onClose: () => void };

const BackgroundEffectsPanel = ({ onClose }: BackgroundEffectsPanelProps) => {
	const { t } = useTranslation();

	return (
		<>
			<CallPanelHeader title={t('Backgrounds')} onClose={onClose} />
			<EffectsPanelPreview>
				<PreviewFrame>
					<SelfPreview />
				</PreviewFrame>
				<BackgroundEffectsSwitch />
			</EffectsPanelPreview>
			<ContextualbarScrollableContent>
				<BackgroundEffectPicker />
			</ContextualbarScrollableContent>
		</>
	);
};

export default BackgroundEffectsPanel;

import { StepperButton, StepperCollapsed, StepperValue } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import ActionButton from './ActionButton.js';

export type ScreenZoomStepperProps = {
	/** How far the screen is zoomed into, as a percentage of its unzoomed size. */
	percent: number;
	canZoomIn: boolean;
	canZoomOut: boolean;
	onZoomIn: () => void;
	onZoomOut: () => void;
	onReset: () => void;
};

/** The zoom of a shared screen, folded into one button that zooms in, and unfolded for as long as the screen is zoomed. */
const ScreenZoomStepper = ({ percent, canZoomIn, canZoomOut, onZoomIn, onZoomOut, onReset }: ScreenZoomStepperProps) => {
	const { t } = useTranslation();

	return (
		<StepperCollapsed
			size='medium'
			icon='magnifier-plus'
			aria-label={t('Zoom')}
			expanded={canZoomOut}
			onExpandedChange={(expanded) => expanded && onZoomIn()}
			extra={<ActionButton icon='arrows-outwards' label={t('Reset_zoom')} onClick={onReset} />}
		>
			<StepperButton icon='magnifier-minus' aria-label={t('Zoom_out')} disabled={!canZoomOut} onPress={onZoomOut} />
			{/* The screen itself announces each new zoom */}
			<StepperValue aria-live='off'>{percent}%</StepperValue>
			<StepperButton icon='magnifier-plus' aria-label={t('Zoom_in')} disabled={!canZoomIn} onPress={onZoomIn} />
		</StepperCollapsed>
	);
};

export default ScreenZoomStepper;

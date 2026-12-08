import { Field, FieldLabel, FieldRow, ToggleSwitch } from '@rocket.chat/fuselage';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { useBackgroundEffectSelection } from '../devices/BackgroundEffectContext.js';

/** Turns background effects off, or back on with the last effect used. */
const BackgroundEffectsSwitch = () => {
	const { t } = useTranslation();
	const id = useId();
	const { effect, applying, toggle } = useBackgroundEffectSelection();

	return (
		<Field>
			<FieldRow>
				<FieldLabel htmlFor={id}>{t('Background_enable_effects')}</FieldLabel>
				<ToggleSwitch id={id} checked={(applying ?? effect).kind !== 'none'} disabled={!!applying} onChange={toggle} />
			</FieldRow>
		</Field>
	);
};

export default BackgroundEffectsSwitch;

import buttonTokens from '@rocket.chat/fuselage-tokens/dist/button.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import type { ToggleSwitchContract } from './ToggleSwitch.contract';
import { ToggleSwitchThumbFrame, ToggleSwitchTrackFrame } from './ToggleSwitch.frames';
import type { ChangeEvents } from '../../types/Attributes.contract';

export type ToggleSwitchProps = ToggleSwitchContract & ChangeEvents<boolean>;

const button = buttonTokens.light;
const stroke = strokeTokens.light;

const trackColors = {
	off: { default: stroke.medium, disabled: button.backgroundSecondaryDisabled },
	on: { default: button.backgroundPrimaryDefault, disabled: button.backgroundPrimaryDisabled },
} as const;

const toggleColors = (checked: boolean, disabled: boolean) => {
	const trackColor = trackColors[checked ? 'on' : 'off'][disabled ? 'disabled' : 'default'];
	return {
		track: { backgroundColor: trackColor, borderColor: trackColor, justifyContent: checked ? 'flex-end' : 'flex-start' },
		thumb: { backgroundColor: disabled && !checked ? button.fontOnSecondaryDisabled : button.fontOnPrimary },
	} as const;
};

function ToggleSwitch({
	checked,
	defaultChecked = false,
	disabled = false,
	onChange,
	labelChildren,
	testID,
	ref,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	'aria-hidden': ariaHidden,
}: ToggleSwitchProps) {
	const [uncontrolledChecked, setUncontrolledChecked] = useState(defaultChecked);
	const isChecked = checked ?? uncontrolledChecked;
	const { track, thumb } = toggleColors(isChecked, disabled);

	return (
		<Pressable
			ref={ref}
			role='switch'
			accessibilityState={{ checked: isChecked, disabled }}
			aria-label={ariaLabel}
			aria-labelledby={ariaLabelledBy}
			aria-describedby={ariaDescribedBy}
			aria-hidden={ariaHidden}
			disabled={disabled}
			testID={testID}
			style={{ flexDirection: 'row', alignItems: 'center' }}
			onPress={() => {
				const next = !isChecked;
				if (checked === undefined) {
					setUncontrolledChecked(next);
				}
				onChange?.(next);
			}}
		>
			{typeof labelChildren === 'string' || typeof labelChildren === 'number' ? <Text>{labelChildren}</Text> : labelChildren}
			<ToggleSwitchTrackFrame backgroundColor={track.backgroundColor} borderColor={track.borderColor} justifyContent={track.justifyContent}>
				<ToggleSwitchThumbFrame backgroundColor={thumb.backgroundColor} />
			</ToggleSwitchTrackFrame>
		</Pressable>
	);
}

export default ToggleSwitch;

import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import type { ChangeEvents } from '../../types/Attributes.contract.js';
import type { ToggleSwitchContract } from './ToggleSwitch.contract.js';
import { ToggleSwitchThumbFrame, ToggleSwitchTrackFrame, toggleSwitchParts } from './ToggleSwitch.frames.js';

export type ToggleSwitchProps = ToggleSwitchContract & ChangeEvents<boolean>;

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
	const { track, thumb } = toggleSwitchParts({ checked: isChecked, disabled });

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

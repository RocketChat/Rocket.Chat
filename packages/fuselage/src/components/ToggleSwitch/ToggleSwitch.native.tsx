import { useState } from 'react';

import { Pressable, styled, Text, View } from '../../primitives';
import type { ChangeEvents } from '../../types/Attributes.contract';
import type { ToggleSwitchContract } from './ToggleSwitch.contract';
import { ToggleSwitchThumbFrame, ToggleSwitchTrackFrame, toggleSwitchParts } from './ToggleSwitch.frames';

export type ToggleSwitchProps = ToggleSwitchContract & ChangeEvents<boolean>;

// The margin centers it in a pressable that is taller, without making the pressable any taller
const ToggleSwitchRow = styled(View, {
	flexDirection: 'row',
	alignItems: 'center',
	marginVertical: 'auto',
});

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
			press={{
				'role': 'switch',
				'aria-checked': isChecked,
				'aria-label': ariaLabel,
				'aria-labelledby': ariaLabelledBy,
				'aria-describedby': ariaDescribedBy,
				'aria-hidden': ariaHidden,
				disabled,
				testID,
				'onPress': () => {
					const next = !isChecked;
					if (checked === undefined) {
						setUncontrolledChecked(next);
					}
					onChange?.(next);
				},
			}}
		>
			<ToggleSwitchRow>
				{typeof labelChildren === 'string' || typeof labelChildren === 'number' ? <Text>{labelChildren}</Text> : labelChildren}
				<ToggleSwitchTrackFrame
					backgroundColor={track.backgroundColor}
					borderColor={track.borderColor}
					justifyContent={track.justifyContent}
				>
					<ToggleSwitchThumbFrame backgroundColor={thumb.backgroundColor} />
				</ToggleSwitchTrackFrame>
			</ToggleSwitchRow>
		</Pressable>
	);
}

export default ToggleSwitch;

import { useState } from 'react';

import { Pressable, styled, Text, View } from '../../primitives';
import type { ChangeEvents } from '../../types/Attributes.contract';
import type { RadioButtonContract } from './RadioButton.contract';

export type RadioButtonProps = RadioButtonContract & ChangeEvents<boolean>;

// The margin centers it in a pressable that is taller, without making the pressable any taller
const RadioButtonRow = styled(View, {
	flexDirection: 'row',
	alignItems: 'center',
	marginVertical: 'auto',
});

const RadioCircle = styled(View, {
	width: 20,
	height: 20,
	borderRadius: 10,
	borderWidth: 1,
	alignItems: 'center',
	justifyContent: 'center',
});

const RadioDot = styled(View, {
	width: 10,
	height: 10,
	borderRadius: 5,
});

const radioColors = (active: boolean, disabled: boolean) => {
	const primary = disabled ? 'rcx-button-background-primary-disabled' : 'rcx-button-background-primary-default';
	const inactiveBorder = disabled ? 'rcx-stroke-light' : 'rcx-stroke-dark';
	return {
		border: active ? primary : inactiveBorder,
		background: disabled ? 'rcx-surface-disabled' : 'rcx-surface-light',
		dot: primary,
	} as const;
};

function RadioButton({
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
}: RadioButtonProps) {
	const [uncontrolledChecked, setUncontrolledChecked] = useState(defaultChecked);
	const isChecked = checked ?? uncontrolledChecked;
	const colors = radioColors(isChecked, disabled);

	return (
		<Pressable
			ref={ref}
			press={{
				'role': 'radio',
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
			<RadioButtonRow>
				{typeof labelChildren === 'string' || typeof labelChildren === 'number' ? <Text>{labelChildren}</Text> : labelChildren}
				<RadioCircle borderColor={colors.border} backgroundColor={colors.background}>
					{isChecked && <RadioDot backgroundColor={colors.dot} />}
				</RadioCircle>
			</RadioButtonRow>
		</Pressable>
	);
}

export default RadioButton;

import nameToCharacterMapping from '@rocket.chat/icons';
import { useState } from 'react';

import { Pressable, styled, Text, View } from '../../primitives';
import type { ChangeEvents } from '../../types/Attributes.contract';
import type { CheckBoxContract } from './CheckBox.contract';
import { CheckBoxFakeFrame, checkBoxPalette } from './CheckBox.frames';

export type CheckBoxProps = CheckBoxContract & ChangeEvents<boolean>;

// The margin centers it in a pressable that is taller, without making the pressable any taller
const CheckBoxRow = styled(View, {
	flexDirection: 'row',
	alignItems: 'center',
	marginVertical: 'auto',
});

const IndeterminateBar = styled(View, {
	width: 10,
	height: 2,
	borderRadius: 1,
});

const CheckIcon = styled(Text, {
	fontFamily: 'RocketChat',
	fontSize: 12,
});

function CheckBox({
	checked,
	defaultChecked = false,
	disabled = false,
	indeterminate = false,
	onChange,
	labelChildren,
	testID,
	ref,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	'aria-hidden': ariaHidden,
}: CheckBoxProps) {
	const [uncontrolledChecked, setUncontrolledChecked] = useState(defaultChecked);
	const isChecked = checked ?? uncontrolledChecked;
	const colors = checkBoxPalette(isChecked || indeterminate, disabled);

	return (
		<Pressable
			ref={ref}
			press={{
				'role': 'checkbox',
				'aria-checked': indeterminate ? 'mixed' : isChecked,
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
			<CheckBoxRow>
				{typeof labelChildren === 'string' || typeof labelChildren === 'number' ? <Text>{labelChildren}</Text> : labelChildren}
				<CheckBoxFakeFrame borderColor={colors.border} backgroundColor={colors.background}>
					{indeterminate && <IndeterminateBar backgroundColor={colors.mark} />}
					{!indeterminate && isChecked && <CheckIcon color={colors.mark}>{nameToCharacterMapping.check}</CheckIcon>}
				</CheckBoxFakeFrame>
			</CheckBoxRow>
		</Pressable>
	);
}

export default CheckBox;

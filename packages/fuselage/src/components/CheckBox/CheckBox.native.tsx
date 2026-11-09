import nameToCharacterMapping from '@rocket.chat/icons';
import { styled, Text as TamaguiText, View as TamaguiView } from '@tamagui/core';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import type { ChangeEvents } from '../../types/Attributes.contract.js';
import type { CheckBoxContract } from './CheckBox.contract.js';
import { CheckBoxFakeFrame, checkBoxPalette } from './CheckBox.frames.js';

export type CheckBoxProps = CheckBoxContract & ChangeEvents<boolean>;

const IndeterminateBar = styled(TamaguiView, {
	width: 10,
	height: 2,
	borderRadius: 1,
});

const CheckIcon = styled(TamaguiText, {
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
			role='checkbox'
			accessibilityState={{
				checked: indeterminate ? 'mixed' : isChecked,
				disabled,
			}}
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
			<CheckBoxFakeFrame borderColor={colors.border} backgroundColor={colors.background}>
				{indeterminate && <IndeterminateBar backgroundColor={colors.mark} />}
				{!indeterminate && isChecked && <CheckIcon color={colors.mark}>{nameToCharacterMapping.check}</CheckIcon>}
			</CheckBoxFakeFrame>
		</Pressable>
	);
}

export default CheckBox;

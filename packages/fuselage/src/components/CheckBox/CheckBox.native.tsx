import borderTokens from '@rocket.chat/fuselage-tokens/dist/border.json';
import buttonTokens from '@rocket.chat/fuselage-tokens/dist/button.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import nameToCharacterMapping from '@rocket.chat/icons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { CheckBoxContract } from './CheckBox.contract';
import type { ChangeEvents } from '../../types/Attributes.contract';

export type CheckBoxProps = CheckBoxContract & ChangeEvents<boolean>;

const btn = buttonTokens.light;
const stroke = strokeTokens.light;
const surface = surfaceTokens.light;
const { radius } = borderTokens;

const palette = {
	unchecked: {
		default: { border: stroke.dark, background: surface.light },
		disabled: { border: stroke.light, background: btn.backgroundSecondaryDisabled },
	},
	checked: {
		default: { border: btn.backgroundPrimaryDefault, background: btn.backgroundPrimaryDefault },
		disabled: { border: btn.backgroundPrimaryDisabled, background: btn.backgroundPrimaryDisabled },
	},
} as const;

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
	const state = disabled ? 'disabled' : 'default';
	const colors = palette[isChecked || indeterminate ? 'checked' : 'unchecked'][state];
	const markColor = disabled ? btn.fontOnPrimaryDisabled : btn.fontOnPrimary;

	return (
		<Pressable
			ref={ref}
			role='checkbox'
			accessibilityState={{ checked: indeterminate ? 'mixed' : isChecked, disabled }}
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
			<View
				style={{
					width: 20,
					height: 20,
					borderWidth: 1,
					borderRadius: radius.small,
					borderColor: colors.border,
					backgroundColor: colors.background,
					alignItems: 'center',
					justifyContent: 'center',
				}}
			>
				{indeterminate && <View style={{ width: 10, height: 2, borderRadius: 1, backgroundColor: markColor }} />}
				{!indeterminate && isChecked && (
					<Text style={{ fontFamily: 'RocketChat', fontSize: 12, color: markColor }}>{nameToCharacterMapping.check}</Text>
				)}
			</View>
		</Pressable>
	);
}

export default CheckBox;

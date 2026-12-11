import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import { styled, View as TamaguiView } from '@tamagui/core';
import { Children, isValidElement, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, Text as RNText, TextInput, View, useColorScheme } from 'react-native';
import type { KeyboardTypeOptions } from 'react-native';

import type { InputBoxContract } from './InputBox.contract';
import { mapPressHandlers } from '../../helpers/mapPressHandlers';

export type InputBoxProps = InputBoxContract & {
	type?: 'text' | 'password' | 'number' | 'email' | 'url' | 'tel' | 'search' | 'textarea';
	value?: string;
	defaultValue?: string;
	onChangeText?: (text: string) => void;
	/** The web-style change callback, for callers shared with the web that read `target.value`. */
	onChange?: (event: { target: { value: string } }) => void;
	onFocus?: () => void;
	onBlur?: () => void;
	autoFocus?: boolean;
	readOnly?: boolean;
	testID?: string;
};

const keyboardTypes: Partial<Record<NonNullable<InputBoxProps['type']>, KeyboardTypeOptions>> = {
	number: 'numeric',
	email: 'email-address',
	url: 'url',
	tel: 'phone-pad',
};

const InputBoxFrame = styled(TamaguiView, {
	flexDirection: 'row',
	paddingVertical: '$space.x8',
	paddingHorizontal: 15,
	borderWidth: 1,
	borderRadius: '$radius.medium',
	variants: {
		small: {
			true: { minHeight: '$size.x32' },
			false: { minHeight: '$size.x40' },
		},
		multiline: {
			true: { alignItems: 'flex-start', minHeight: 100 },
			false: { alignItems: 'center' },
		},
	},
});

type PressableAddon = { onClick?: () => void; onPress?: () => void };

const renderAddon = (addon: ReactNode, disabled: boolean | undefined) => {
	const handlers = isValidElement<PressableAddon>(addon) && !disabled ? mapPressHandlers(addon.props) : {};

	if (!Object.keys(handlers).length) {
		return (
			<View pointerEvents={disabled ? 'none' : 'auto'} style={{ opacity: disabled ? 0.5 : 1 }}>
				{Children.map(addon, (child) =>
					typeof child === 'string' || typeof child === 'number' ? <RNText>{String(child)}</RNText> : child,
				)}
			</View>
		);
	}

	return (
		<Pressable accessibilityRole='button' hitSlop={8} onPress={handlers.onPress}>
			{addon}
		</Pressable>
	);
};

function InputBox({
	type = 'text',
	value,
	defaultValue,
	onChangeText,
	onChange,
	onFocus,
	onBlur,
	autoFocus,
	readOnly,
	testID,
	placeholder,
	startAddon,
	endAddon,
	error,
	small,
	disabled,
	invisible,
}: InputBoxProps) {
	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
	const scheme = useColorScheme();
	const theme = scheme === 'dark' ? 'dark' : 'light';
	const font = fontTokens[theme];
	const stroke = strokeTokens[theme];
	const surface = surfaceTokens[theme];

	const [focused, setFocused] = useState(false);
	const multiline = type === 'textarea';
	let borderColor: string = stroke.light;
	if (error) {
		borderColor = stroke.error;
	} else if (focused) {
		borderColor = stroke.highlight;
	}

	let opacity = 1;
	if (invisible) {
		opacity = 0;
	} else if (disabled) {
		opacity = 0.5;
	}

	return (
		<InputBoxFrame
			small={!!small}
			multiline={multiline}
			borderColor={borderColor}
			backgroundColor={disabled ? surface.disabled : surface.light}
			opacity={opacity}
			pointerEvents={invisible ? 'none' : 'auto'}
			aria-hidden={invisible}
		>
			{startAddon ? <View style={{ marginRight: 8 }}>{renderAddon(startAddon, disabled)}</View> : null}
			<TextInput
				testID={testID}
				value={value}
				defaultValue={defaultValue}
				placeholder={placeholder}
				placeholderTextColor={font.hint}
				onChangeText={(text: string) => {
					onChangeText?.(text);
					onChange?.({ target: { value: text } });
				}}
				onFocus={() => {
					setFocused(true);
					onFocus?.();
				}}
				onBlur={() => {
					setFocused(false);
					onBlur?.();
				}}
				autoFocus={autoFocus && !invisible}
				editable={!disabled && !readOnly && !invisible}
				multiline={multiline}
				secureTextEntry={type === 'password'}
				keyboardType={keyboardTypes[type]}
				autoCapitalize={type === 'text' || type === 'textarea' ? undefined : 'none'}
				accessibilityState={{ disabled }}
				aria-invalid={!!error}
				style={{ flex: 1, padding: 0, fontSize: 14, lineHeight: 20, fontWeight: '500', color: font.titlesLabels }}
			/>
			{endAddon ? <View style={{ marginLeft: 8 }}>{renderAddon(endAddon, disabled)}</View> : null}
		</InputBoxFrame>
	);
}

export default InputBox;

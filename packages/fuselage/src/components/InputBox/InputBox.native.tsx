import { useTheme } from '@tamagui/core';
import { Children, isValidElement, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, TextInput } from 'react-native';
import type { KeyboardTypeOptions } from 'react-native';

import { mapPressHandlers } from '../../helpers/mapPressHandlers';
import { styled, Text, View } from '../../primitives';
import type { InputBoxContract } from './InputBox.contract';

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

const InputBoxFrame = styled(View, {
	flexDirection: 'row',
	paddingVertical: 'x8',
	paddingHorizontal: 15,
	borderWidth: 1,
	borderRadius: 'medium',
	variants: {
		small: {
			true: { minHeight: 'x32' },
			false: { minHeight: 'x40' },
		},
		multiline: {
			true: { alignItems: 'flex-start', minHeight: 100 },
			false: { alignItems: 'center' },
		},
	} as const,
});

const InputAddonFrame = styled(View, {
	variants: {
		side: { start: { marginRight: 8 }, end: { marginLeft: 8 } },
	},
});

type PressableAddon = { onClick?: () => void; onPress?: () => void };

const renderAddon = (addon: ReactNode, disabled: boolean | undefined) => {
	const handlers = isValidElement<PressableAddon>(addon) && !disabled ? mapPressHandlers(addon.props) : {};

	if (!Object.keys(handlers).length) {
		return (
			<View pointerEvents={disabled ? 'none' : 'auto'}>
				{Children.map(addon, (child) => (typeof child === 'string' || typeof child === 'number' ? <Text>{String(child)}</Text> : child))}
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
	// the text input is React Native's, styled outside Tamagui, so it reads its colors from the same theme as the frame
	const theme = useTheme();

	const [focused, setFocused] = useState(false);
	const multiline = type === 'textarea';
	let borderColor: 'rcx-stroke-light' | 'rcx-stroke-error' | 'rcx-stroke-highlight' = 'rcx-stroke-light';
	if (error) {
		borderColor = 'rcx-stroke-error';
	} else if (focused) {
		borderColor = 'rcx-stroke-highlight';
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
			backgroundColor={disabled ? 'rcx-surface-disabled' : 'rcx-surface-light'}
			opacity={opacity}
			pointerEvents={invisible ? 'none' : 'auto'}
			aria-hidden={invisible}
		>
			{startAddon ? <InputAddonFrame side='start'>{renderAddon(startAddon, disabled)}</InputAddonFrame> : null}
			<TextInput
				testID={testID}
				value={value}
				defaultValue={defaultValue}
				placeholder={placeholder}
				placeholderTextColor={theme['rcx-font-hint'].val}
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
				style={{ flex: 1, padding: 0, fontSize: 14, lineHeight: 20, fontWeight: '500', color: theme['rcx-font-titles-labels'].val }}
			/>
			{endAddon ? <InputAddonFrame side='end'>{renderAddon(endAddon, disabled)}</InputAddonFrame> : null}
		</InputBoxFrame>
	);
}

export default InputBox;

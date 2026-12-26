import { styled } from '@tamagui/core';
import { createElement } from 'react';
import { TextInput } from 'react-native';

import type { ChangeEvents } from '../../types/Attributes.contract';
import type { Frame, Primitive } from '../Frame';
import type { TextFieldContract } from './TextField.contract';

/** The contract as the React Native renderer takes it. */
export type TextFieldProps = TextFieldContract &
	ChangeEvents<string> & {
		/** Takes a text of many lines. */
		multiline?: boolean;
	};

const keyboards = {
	text: undefined,
	search: undefined,
	email: 'email-address',
	url: 'url',
	tel: 'phone-pad',
	number: 'numeric',
	password: undefined,
} as const;

const NativeTextField = ({ type = 'text', disabled, readOnly, onChange, ...props }: TextFieldProps) =>
	createElement(TextInput, {
		...props,
		editable: !disabled && !readOnly,
		// Android cannot type in a `url` field that is also told it is not secure
		secureTextEntry: type === 'password' || undefined,
		keyboardType: keyboards[type],
		autoCapitalize: type === 'text' ? undefined : 'none',
		accessibilityState: { disabled },
		onChangeText: onChange,
	});

const nativeInput = {
	isInput: true,
	isText: true,
	// Tamagui drops an `onChange` on React Native, where it takes it for the DOM event
	neverSkipProps: { onChange: 1 },
} as const;

/** A field the user types text in, and what the frame of every such field is made of. */
export const TextField = styled(NativeTextField, {}, nativeInput) as unknown as Frame<unknown, 'field'> & Primitive<'field'>;

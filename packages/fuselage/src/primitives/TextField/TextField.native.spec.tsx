import { render } from '@testing-library/react';
import type { ComponentType } from 'react';

import { TextField as NativeTextField, type TextFieldProps } from './TextField.native';

// The frame types follow the platform, which is the web here
const TextField = NativeTextField as unknown as ComponentType<TextFieldProps>;

const mockTextInput = jest.fn<null, [Record<string, unknown>]>(() => null);

jest.mock('react-native', () => ({ TextInput: (props: Record<string, unknown>) => mockTextInput(props) }), { virtual: true });

const textInput = () => mockTextInput.mock.lastCall?.[0];

describe('TextField on React Native', () => {
	it.each([
		['text', undefined, undefined, undefined],
		['search', undefined, 'none', undefined],
		['email', 'email-address', 'none', undefined],
		['url', 'url', 'none', undefined],
		['tel', 'phone-pad', 'none', undefined],
		['number', 'numeric', 'none', undefined],
		['password', undefined, 'none', true],
	] as const)('asks for the keyboard of the type %s', (type, keyboardType, autoCapitalize, secureTextEntry) => {
		render(<TextField type={type} />);

		expect(textInput()?.secureTextEntry).toBe(secureTextEntry);
		expect(textInput()?.keyboardType).toBe(keyboardType);
		expect(textInput()?.autoCapitalize).toBe(autoCapitalize);
		expect(textInput()).not.toHaveProperty('type');
	});

	it('can be typed in unless it is disabled or read only', () => {
		render(<TextField />);
		expect(textInput()).toMatchObject({ editable: true });

		render(<TextField readOnly />);
		expect(textInput()).toMatchObject({ editable: false, accessibilityState: { disabled: undefined } });

		render(<TextField disabled />);
		expect(textInput()).toMatchObject({ editable: false, accessibilityState: { disabled: true } });
	});

	it('takes its value and its placeholder', () => {
		render(<TextField value='Ada' placeholder='Your name' />);

		expect(textInput()).toMatchObject({ value: 'Ada', placeholder: 'Your name' });
	});

	it('reports what is typed, and not the event', () => {
		const onChange = jest.fn();
		render(<TextField multiline onChange={onChange} />);

		expect(textInput()).toMatchObject({ multiline: true });
		expect(textInput()?.onChange).toBeUndefined();
		(textInput()?.onChangeText as (text: string) => void)('Ada');

		expect(onChange).toHaveBeenCalledWith('Ada');
	});
});

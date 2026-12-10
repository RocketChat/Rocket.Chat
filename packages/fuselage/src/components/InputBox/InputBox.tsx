import type { ReactNode } from 'react';
import { useRef } from 'react';

import type { InputBoxContract } from './InputBox.contract.js';
import InputBoxAddon from './InputBoxAddon.js';
import InputBoxWrapper from './InputBoxWrapper.js';
import InputField from './InputField.js';
import { useInputValidity } from './useInputValidity.js';
import { mergeRefs } from '../../helpers/mergeRefs.js';
import type { WebFieldAttributes, WebFieldElement } from '../../types/WebBoundProps.js';
import { Icon } from '../Icon/index.js';

export type InputBoxProps<T extends WebFieldElement = any> = Omit<WebFieldAttributes<T>, 'type' | keyof InputBoxContract> &
	InputBoxContract & {
		/** Lands on the wrapper when there is an addon, and on the input otherwise. */
		className?: string;
		input?: ReactNode;
		type:
			| 'button'
			| 'checkbox'
			| 'color'
			| 'date'
			| 'datetime'
			| 'datetime-local'
			| 'email'
			| 'file'
			| 'hidden'
			| 'image'
			| 'month'
			| 'number'
			| 'password'
			| 'radio'
			| 'range'
			| 'reset'
			| 'search'
			| 'submit'
			| 'tel'
			| 'text'
			| 'time'
			| 'url'
			| 'week'
			| 'textarea'
			| 'select';
	};

// Firefox shows its own calendar button in a date field, which the field cannot hide
const drawsItsOwnDatePicker = typeof CSS !== 'undefined' && Boolean(CSS.supports?.('-moz-orient', 'inline'));

const controlOf = (type: InputBoxProps['type'], multiple: boolean | undefined) => {
	if (type === 'textarea') return 'textarea';
	if (type === 'select') return multiple ? 'select-multiple' : 'select';
	return undefined;
};

const layoutOf = (type: InputBoxProps['type'], small: boolean | undefined, endAddonFlush: boolean | undefined) => {
	if (small) return 'small';
	if (type === 'textarea') return endAddonFlush ? 'textarea-flush' : 'textarea';
	return endAddonFlush ? 'flush' : 'regular';
};

/**
 * A decorated input control with support for addons.
 *
 * Usually you'll perfer to use `-Input` (e.g. <LinkTo kind='Forms/TextInput' story='Default'>`TextInput`</LinkTo>)
 * components over this one because it works as a construction block for them.
 */
function InputBox<T extends HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>({
	ref,
	className,
	startAddon,
	endAddon,
	endAddonFlush,
	error,
	hidden,
	invisible,
	multiple,
	placeholderVisible,
	type = 'text',
	small,
	input: _input,
	...props
}: InputBoxProps<T>) {
	const innerRef = useRef<T>(null);
	const [validity, validityRef] = useInputValidity(error);
	const mergedRef = mergeRefs(ref, innerRef, validityRef);
	let defaultAddon = endAddon;

	const handleAddonClick = () => (innerRef.current as HTMLInputElement).showPicker();

	if (type === 'date') {
		defaultAddon = <Icon name='calendar' size='x20' onClick={handleAddonClick} />;
	}
	if (type === 'time') {
		defaultAddon = <Icon name='clock' size='x20' onClick={handleAddonClick} />;
	}

	const is = (type === 'textarea' && 'textarea') || (type === 'select' && 'select') || 'input';
	const inputType = type === 'textarea' || type === 'select' ? undefined : type;
	const modifiers = [multiple && 'multiple', placeholderVisible && 'placeholder-visible', small && 'small', `type-${type}`].filter(
		(modifier): modifier is string => Boolean(modifier),
	);

	if (!defaultAddon && !startAddon) {
		return (
			<InputField
				{...props}
				is={is}
				className={className}
				hidden={hidden}
				invisible={invisible}
				multiple={multiple}
				ref={mergedRef}
				htmlSize={1}
				type={inputType}
				validity={validity}
				box={small ? 'small' : 'regular'}
				control={controlOf(type, multiple)}
				placeholderVisible={placeholderVisible}
				modifiers={modifiers}
			/>
		);
	}

	return (
		<InputBoxWrapper
			className={className}
			hidden={hidden}
			invisible={invisible}
			validity={validity}
			layout={layoutOf(type, small, endAddonFlush)}
			endAddonFlush={endAddonFlush}
		>
			{startAddon && (
				<InputBoxAddon side='start' disabled={validity.disabled}>
					{startAddon}
				</InputBoxAddon>
			)}
			<InputField
				{...props}
				is={is}
				multiple={multiple}
				ref={mergedRef}
				htmlSize={1}
				type={inputType}
				validity={validity}
				box={small ? 'inset-small' : 'inset'}
				control={controlOf(type, multiple)}
				placeholderVisible={placeholderVisible}
				modifiers={[...modifiers, 'undecorated']}
			/>
			{defaultAddon && !(type === 'date' && drawsItsOwnDatePicker) && (
				<InputBoxAddon side='end' disabled={validity.disabled}>
					{defaultAddon}
				</InputBoxAddon>
			)}
		</InputBoxWrapper>
	);
}

export default InputBox;

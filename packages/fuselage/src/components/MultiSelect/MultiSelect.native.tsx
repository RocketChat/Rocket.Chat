import { useState } from 'react';

import BottomSheet from '../../helpers/BottomSheet.native';
import { Icon, Pressable } from '../../primitives';
import { CheckBox } from '../CheckBox';
import type { SelectOption } from '../Select';
import { SelectOptionFrame, SelectOptionText, SelectTriggerFrame, SelectTriggerText } from '../Select/SelectSheet.frames';

export type MultiSelectProps = {
	'options': SelectOption[];
	'value'?: SelectOption[0][];
	'onChange': (values: SelectOption[0][]) => void;
	'placeholder'?: string;
	'disabled'?: boolean;
	'error'?: string;
	'aria-label'?: string;
};

function MultiSelect({
	options,
	value = [],
	onChange,
	placeholder = '',
	disabled = false,
	error,
	'aria-label': ariaLabel,
}: MultiSelectProps) {
	const [open, setOpen] = useState(false);
	const summary = options
		.filter(([key]) => value.includes(key))
		.map(([, label]) => label)
		.join(', ');

	const toggle = (key: string) => onChange(value.includes(key) ? value.filter((current) => current !== key) : [...value, key]);

	return (
		<>
			<Pressable
				press={{ 'role': 'combobox', 'aria-label': ariaLabel, 'aria-expanded': open, disabled, 'onPress': () => setOpen(true) }}
				frame
			>
				<SelectTriggerFrame border={error ? 'error' : 'default'} look={disabled ? 'disabled' : 'enabled'}>
					<SelectTriggerText numberOfLines={1} tone={summary ? 'value' : 'placeholder'}>
						{summary || placeholder}
					</SelectTriggerText>
					<Icon name='chevron-down' size='x16' color='rcx-font-hint' />
				</SelectTriggerFrame>
			</Pressable>
			<BottomSheet open={open} onClose={() => setOpen(false)}>
				{options.map(([key, label]) => (
					<Pressable key={key} press={{ 'role': 'option', 'aria-selected': value.includes(key), 'onPress': () => toggle(key) }} frame>
						<SelectOptionFrame gap='x12'>
							<CheckBox checked={value.includes(key)} onChange={() => toggle(key)} aria-label={label} />
							<SelectOptionText>{label}</SelectOptionText>
						</SelectOptionFrame>
					</Pressable>
				))}
			</BottomSheet>
		</>
	);
}

export default MultiSelect;

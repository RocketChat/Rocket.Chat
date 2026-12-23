import { useState } from 'react';

import BottomSheet from '../../helpers/BottomSheet.native';
import { Icon, Pressable } from '../../primitives';
import type { SelectOption } from './SelectLegacy';
import { SelectOptionFrame, SelectOptionText, SelectTriggerFrame, SelectTriggerText } from './SelectSheet.frames';

export type SelectProps = {
	'options': SelectOption[];
	'value'?: string | null;
	'defaultSelectedKey'?: string;
	'onChange'?: (key: string) => void;
	'placeholder'?: string;
	'disabled'?: boolean;
	'error'?: string;
	'aria-label'?: string;
};

function Select({
	options,
	value,
	defaultSelectedKey,
	onChange,
	placeholder = '',
	disabled = false,
	error,
	'aria-label': ariaLabel,
}: SelectProps) {
	const [open, setOpen] = useState(false);
	const [uncontrolled, setUncontrolled] = useState<string | undefined>(defaultSelectedKey);
	const selectedKey = value === undefined ? uncontrolled : value;
	const selected = options.find(([key]) => key === selectedKey);

	return (
		<>
			<Pressable
				press={{ 'role': 'combobox', 'aria-label': ariaLabel, 'aria-expanded': open, disabled, 'onPress': () => setOpen(true) }}
				frame
			>
				<SelectTriggerFrame border={error ? 'error' : 'default'} look={disabled ? 'disabled' : 'enabled'}>
					<SelectTriggerText tone={selected ? 'value' : 'placeholder'}>{selected ? selected[1] : placeholder}</SelectTriggerText>
					<Icon name='chevron-down' size='x16' color='rcx-font-hint' />
				</SelectTriggerFrame>
			</Pressable>
			<BottomSheet open={open} onClose={() => setOpen(false)}>
				{options.map(([key, label]) => (
					<Pressable
						key={key}
						press={{
							'role': 'option',
							'aria-selected': key === selectedKey,
							'onPress': () => {
								setUncontrolled(key);
								onChange?.(key);
								setOpen(false);
							},
						}}
						frame
					>
						<SelectOptionFrame backgroundColor={key === selectedKey ? 'rcx-surface-selected' : 'rcx-surface-light'}>
							<SelectOptionText>{label}</SelectOptionText>
							{key === selectedKey && <Icon name='check' size='x16' color='rcx-font-info' />}
						</SelectOptionFrame>
					</Pressable>
				))}
			</BottomSheet>
		</>
	);
}

export default Select;

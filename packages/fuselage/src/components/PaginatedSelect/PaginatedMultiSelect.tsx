import { useStableCallback, useMergedRefs } from '@rocket.chat/fuselage-hooks';
import { useState, useRef, useId, type ComponentType, type ReactNode, type MouseEvent, type CSSProperties } from 'react';

import { prevent } from '../../helpers/prevent.js';
import type { ElementProps } from '../../types/ElementProps.js';
import { AnimatedVisibility } from '../AnimatedVisibility/index.js';
import { Chip } from '../Chip/index.js';
import { Icon } from '../Icon/index.js';
import { Option } from '../Option/index.js';
import { useVisible } from '../Options/useVisible.js';
import { OptionsPaginated } from '../OptionsPaginated/index.js';
import { PositionAnimated } from '../PositionAnimated/index.js';
import SelectAddon from '../Select/SelectAddon.js';
import SelectBox from '../Select/SelectBox.js';
import SelectField from '../Select/SelectField.js';
import SelectFocus from '../Select/SelectFocus.js';
import SelectValues from '../Select/SelectValues.js';

export type PaginatedMultiSelectOption = {
	value: string | number;
	label: string;
};

export type PaginatedMultiSelectProps = Omit<ElementProps<HTMLDivElement>, 'onChange' | 'style'> & {
	error?: boolean;
	name?: string;
	disabled?: boolean;
	filter?: string;
	options: PaginatedMultiSelectOption[];
	withTitle?: boolean;
	placeholder?: string;
	endReached?: (start?: number, end?: number) => void;
	value?: PaginatedMultiSelectOption[];
	onChange: (values: PaginatedMultiSelectOption[]) => void;
	renderOptions?: ComponentType<{
		'width'?: CSSProperties['width'];
		'multiple'?: boolean;
		'filter'?: string;
		'role'?: string;
		'aria-label'?: string;
		'aria-labelledby'?: string;
		'options': PaginatedMultiSelectOption[];
		'cursor': number;
		'endReached'?: (start?: number, end?: number) => void;
		'renderItem'?: ComponentType<{
			role?: string;
			label?: ReactNode;
			title?: string;
			selected?: boolean;
			index?: number;
			focus?: boolean;
			value?: string | number;
			onMouseDown?: (e: MouseEvent<HTMLElement>) => void;
		}>;
		'onSelect': (option: [unknown, string]) => void;
		'onMouseDown'?: (e: MouseEvent<HTMLElement>) => void;
	}>;
	renderItem?: ComponentType<{
		role?: string;
		label?: ReactNode;
		title?: string;
		selected?: boolean;
		index?: number;
		focus?: boolean;
		value?: string | number;
		onMouseDown?: (e: MouseEvent<HTMLElement>) => void;
	}>;
	anchor?: any;
};

const PaginatedMultiSelect = ({
	'ref': outerRef,
	withTitle,
	value,
	filter,
	options = [],
	error,
	disabled,
	'anchor': Anchor = SelectFocus,
	onChange = () => undefined,
	placeholder,
	'renderOptions': OptionsComponent = OptionsPaginated,
	renderItem = Option,
	endReached,
	id,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	'aria-invalid': ariaInvalid,
	...props
}: PaginatedMultiSelectProps) => {
	const [internalValue, setInternalValue] = useState(value || []);

	const currentValue = value !== undefined ? value : internalValue;

	const selectedOptions = options.filter((option) => currentValue.some((opt) => opt.value === option.value));

	const [visible, hide, show] = useVisible();

	const ref = useRef<HTMLInputElement>(null);
	const containerRef = useRef<HTMLElement>(null);
	const generatedId = useId();
	const anchorId = id ?? generatedId;
	const containerMergedRef = useMergedRefs(outerRef, containerRef);

	const handleClick = useStableCallback(() => {
		if (visible === AnimatedVisibility.VISIBLE) {
			return hide();
		}
		if (ref?.current) {
			ref.current.focus();
			return show();
		}
	});

	const addOption = (value: unknown) => {
		const option = options.find((opt) => opt.value === value);
		if (!option) {
			return;
		}

		const newValue = [...currentValue, option];
		setInternalValue(newValue);
		onChange(newValue);
	};

	const removeOption = (value: unknown) => {
		const newValue = currentValue.filter((opt) => opt.value !== value);

		setInternalValue(newValue);
		onChange(newValue);
	};

	const toggleOption = (value: unknown) => {
		if (currentValue.some((opt) => opt.value === value)) {
			removeOption(value);
			return;
		}

		addOption(value);
	};

	return (
		<SelectBox is='div' layout='regular' invalid={!!error} disabled={disabled} onClick={handleClick} {...props} ref={containerMergedRef}>
			<SelectField>
				<SelectValues spacious role='listbox' aria-labelledby={anchorId}>
					<Anchor
						disabled={disabled}
						ref={ref}
						aria-haspopup='listbox'
						id={anchorId}
						aria-label={ariaLabel}
						aria-labelledby={ariaLabelledBy}
						aria-describedby={ariaDescribedBy}
						aria-invalid={ariaInvalid}
						onClick={show}
						onBlur={hide}
						order={1}
						rcx-input-box--undecorated
					>
						{placeholder ?? null}
					</Anchor>

					{selectedOptions.map(({ value, label }, index) => (
						<Chip
							key={value ?? index}
							className='rcx-select__chip'
							capped
							title={withTitle ? label : undefined}
							tabIndex={-1}
							role='option'
							onClick={(e) => {
								prevent(e);
								removeOption(value);
							}}
						>
							{label}
						</Chip>
					))}
				</SelectValues>
			</SelectField>
			<SelectAddon>
				<Icon name={visible === AnimatedVisibility.VISIBLE ? 'cross' : 'chevron-down'} size='x20' />
			</SelectAddon>
			<PositionAnimated visible={visible} anchor={containerRef} width='anchor'>
				<OptionsComponent
					onMouseDown={prevent}
					multiple
					filter={filter}
					role='listbox'
					aria-labelledby={anchorId}
					options={options}
					cursor={-1}
					endReached={endReached}
					renderItem={renderItem}
					onSelect={([value]) => {
						toggleOption(value);
					}}
				/>
			</PositionAnimated>
		</SelectBox>
	);
};

export default PaginatedMultiSelect;

import { useMergedRefs, useStableCallback } from '@rocket.chat/fuselage-hooks';
import type { ElementType, MouseEventHandler, ReactNode, RefAttributes } from 'react';
import { useState, useRef, useEffect, useId } from 'react';

import { prevent } from '../../helpers/prevent.js';
import type { ElementProps } from '../../types/ElementProps.js';
import { AnimatedVisibility } from '../AnimatedVisibility/index.js';
import type { IconProps } from '../Icon/index.js';
import { Icon } from '../Icon/index.js';
import { CheckOption } from '../Option/index.js';
import { Options, useCursor } from '../Options/index.js';
import { PositionAnimated } from '../PositionAnimated/index.js';
import type { SelectOption } from '../Select/index.js';
import SelectAddon from '../Select/SelectAddon.js';
import SelectBox from '../Select/SelectBox.js';
import SelectField from '../Select/SelectField.js';
import SelectValues from '../Select/SelectValues.js';
import MultiSelectAnchor from './MultiSelectAnchor.js';
import type { MultiSelectAnchorParams } from './MultiSelectAnchorParams.js';
import { SelectedOptions } from './SelectedOptions.js';

export type MultiSelectProps = Omit<ElementProps<HTMLDivElement>, 'ref' | 'onChange' | 'style'> &
	RefAttributes<HTMLInputElement> & {
		name?: string;
		disabled?: boolean;
		placeholder?: string;
		filter?: string;
		value?: SelectOption[0][];
		error?: string;
		options: SelectOption[];
		onChange: (params: SelectOption[0][]) => void;
		getLabel?: (params: SelectOption) => SelectOption[1];
		getValue?: (params: SelectOption) => SelectOption[0];
		customEmpty?: string;
		anchor?: ElementType<MultiSelectAnchorParams>;
		renderOptions?: ElementType;
		renderItem?: ElementType;
		renderSelected?: ElementType<{
			value: SelectOption[0];
			label: SelectOption[1];
			onMouseDown: MouseEventHandler;
			onClick: MouseEventHandler;
			children: ReactNode;
		}>;
		addonIcon?: IconProps['name'];
		setFilter?: (filter: string) => void;
	};

/**
 * An input for selection of options.
 */
function MultiSelect({
	ref,
	value,
	filter,
	setFilter,
	options = [],
	error,
	disabled,
	anchor: Anchor = MultiSelectAnchor,
	onChange = () => undefined,
	getLabel = ([, label] = ['', '']) => label,
	getValue = ([value]) => value,
	placeholder,
	renderOptions: _Options = Options,
	renderItem,
	customEmpty,
	renderSelected: RenderSelected,
	addonIcon,
	...props
}: MultiSelectProps) {
	const [internalValue, setInternalValue] = useState<SelectOption[0][]>(value || []);
	const [syncedValue, setSyncedValue] = useState(value);
	if (value !== syncedValue) {
		setSyncedValue(value);
		setInternalValue(value || []);
	}

	const [currentOptionValue, setCurrentOption] = useState<SelectOption[0]>();

	const index = options.findIndex((option) => getValue(option) === currentOptionValue);

	const internalChanged = ([value]: SelectOption) => {
		if (internalValue.includes(value)) {
			setCurrentOption(undefined);
			const newValue = internalValue.filter((item) => item !== value);
			setInternalValue(newValue);
			return onChange(newValue);
		}
		setFilter?.('');
		setCurrentOption(value);
		const newValue = [...internalValue, value];
		setInternalValue(newValue);
		return onChange(newValue);
	};

	const mapOptions = ([value, label]: SelectOption): SelectOption => {
		if (internalValue.includes(value)) {
			return [value, label, true];
		}
		return [value, label];
	};

	const applyFilter = ([, option]: SelectOption) => !filter || option.toLowerCase().includes(filter.toLowerCase());

	const filteredOptions: SelectOption[] = options.filter(applyFilter).map(mapOptions);

	const [cursor, handleKeyDown, handleKeyUp, reset, [visible, hide, show]] = useCursor(index, filteredOptions, internalChanged);

	useEffect(reset, [filter, reset]);

	const innerRef = useRef<HTMLElement>(null);
	const anchorRef = useMergedRefs(ref, innerRef);

	const containerRef = useRef<HTMLElement>(null);

	const handleClick = useStableCallback(() => {
		if (visible === AnimatedVisibility.VISIBLE) {
			return hide();
		}
		innerRef.current?.focus();
		return show();
	});

	const generatedId = useId();
	const anchorId = props.id ?? generatedId;
	const listboxId = `${anchorId}-listbox`;

	const {
		id,
		name,
		'aria-label': ariaLabel,
		'aria-labelledby': ariaLabelledBy,
		'aria-describedby': ariaDescribedBy,
		'aria-invalid': ariaInvalid,
		'aria-required': ariaRequired,
		autoFocus,
		...containerProps
	} = props;

	return (
		<SelectBox
			is='div'
			layout='regular'
			animated
			invalid={!!error}
			disabled={disabled}
			ref={containerRef}
			onClick={handleClick}
			{...containerProps}
		>
			<SelectField>
				<SelectValues>
					<Anchor
						ref={anchorRef}
						disabled={disabled ?? false}
						onClick={show}
						onBlur={hide}
						onKeyDown={handleKeyDown}
						onKeyUp={handleKeyUp}
						role='combobox'
						aria-expanded={visible === AnimatedVisibility.VISIBLE}
						aria-haspopup='listbox'
						aria-controls={listboxId}
						id={anchorId}
						name={name}
						aria-label={ariaLabel}
						aria-labelledby={ariaLabelledBy}
						aria-describedby={ariaDescribedBy}
						aria-invalid={ariaInvalid}
						aria-required={ariaRequired}
						autoFocus={autoFocus}
					>
						{internalValue.length === 0 ? placeholder : null}
					</Anchor>
					{internalValue.map((value: SelectOption[0]) => {
						const currentOption = options.find(([val]) => val === value) as SelectOption;
						return RenderSelected ? (
							<RenderSelected
								value={value}
								key={value}
								label={getLabel(currentOption)}
								onMouseDown={prevent}
								onClick={(e) => {
									prevent(e);
									internalChanged(currentOption);
								}}
							>
								{getLabel(currentOption)}
							</RenderSelected>
						) : (
							<SelectedOptions
								tabIndex={-1}
								key={String(value)}
								onMouseDown={prevent}
								onClick={(e) => {
									prevent(e);
									internalChanged(currentOption);
								}}
							>
								{getLabel(currentOption)}
							</SelectedOptions>
						);
					})}
				</SelectValues>
			</SelectField>
			<SelectAddon>
				<Icon name={visible === AnimatedVisibility.VISIBLE ? 'chevron-up' : addonIcon || 'chevron-down'} size='x20' />
			</SelectAddon>
			<PositionAnimated visible={visible} anchor={containerRef} width='anchor'>
				<_Options
					onMouseDown={prevent}
					multiple
					filter={filter}
					renderItem={renderItem || CheckOption}
					id={listboxId}
					aria-labelledby={anchorId}
					options={filteredOptions}
					onSelect={internalChanged}
					cursor={cursor}
					customEmpty={customEmpty}
				/>
			</PositionAnimated>
		</SelectBox>
	);
}

export default MultiSelect;

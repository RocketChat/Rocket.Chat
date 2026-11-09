import { useMergedRefs, useStableCallback } from '@rocket.chat/fuselage-hooks';
import type { ElementType, MouseEvent, RefAttributes } from 'react';
import { useState, useRef, useEffect, useMemo, useId } from 'react';

import type { ElementProps } from '../../types/ElementProps.js';
import { AnimatedVisibility } from '../AnimatedVisibility/index.js';
import { Icon, type IconProps } from '../Icon/index.js';
import type { OptionType } from '../Options/index.js';
import { Options, useCursor } from '../Options/index.js';
import { PositionAnimated } from '../PositionAnimated/index.js';
import SelectAddon from './SelectAddon.js';
import SelectBox from './SelectBox.js';
import SelectFocus from './SelectFocus.js';
import SelectItem from './SelectItem.js';
import SelectWrapper from './SelectWrapper.js';

export type SelectOption = readonly [value: string, label: string, selected?: boolean];

export type SelectProps = Omit<ElementProps<HTMLDivElement>, 'ref' | 'onChange' | 'style'> &
	RefAttributes<HTMLInputElement> & {
		value?: string | number;
		name?: string;
		disabled?: boolean;
		placeholder?: string;
		anchor?: ElementType;
		error?: string;
		options: SelectOption[];
		onChange: (value: SelectOption[0]) => void;
		getLabel?: (params: SelectOption) => SelectOption[1];
		getValue?: (params: SelectOption) => SelectOption[0];
		filter?: string;
		renderOptions?: ElementType;
		renderItem?: ElementType;
		renderSelected?: ElementType;
		customEmpty?: string;
		addonIcon?: IconProps['name'];
	};

function SelectLegacy({
	ref,
	value,
	filter,
	error,
	disabled,
	options = [],
	'anchor': Anchor = SelectFocus,
	onChange = () => undefined,
	getValue = ([value] = ['', '']) => value,
	getLabel = ([, label] = ['', '']) => label,
	placeholder = '',
	renderItem,
	'renderSelected': RenderSelected,
	'renderOptions': _Options = Options,
	addonIcon,
	customEmpty,
	id,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	'aria-invalid': ariaInvalid,
	autoFocus,
	...props
}: SelectProps) {
	const [internalValue, setInternalValue] = useState(value || '');
	const [syncedValue, setSyncedValue] = useState(value);
	if (value !== syncedValue) {
		setSyncedValue(value);
		setInternalValue(value || '');
	}

	const internalChangedByKeyboard = useStableCallback(([value]: OptionType) => {
		setInternalValue(value);
		onChange(value as SelectOption[0]); // FIXME
	});

	const option = options.find((option) => getValue(option) === internalValue) as SelectOption;

	const index = options.indexOf(option);

	const filteredOptions = useMemo<OptionType[]>((): OptionType[] => {
		const mapOptions = ([value, label]: SelectOption): OptionType => {
			if (internalValue === value) {
				return [value, label, true];
			}
			return [value, label];
		};

		const applyFilter = ([, option]: SelectOption) => !filter || ~option.toLowerCase().indexOf(filter.toLowerCase());

		return options.filter(applyFilter).map(mapOptions);
	}, [options, internalValue, filter]);

	const [cursor, handleKeyDown, handleKeyUp, reset, [visible, hide, show]] = useCursor(index, filteredOptions, internalChangedByKeyboard);

	const innerRef = useRef<HTMLInputElement | null>(null);
	const anchorRef = useMergedRefs(ref, innerRef);
	const generatedId = useId();
	const anchorId = id ?? generatedId;

	const internalChangedByClick = useStableCallback(([value]: OptionType) => {
		setInternalValue(value);
		onChange(value as SelectOption[0]); // FIXME
		hide();
	});

	const containerRef = useRef<HTMLElement>(null);

	const didMount = useRef(false);
	useEffect(() => {
		if (didMount.current) {
			reset();
		}
		didMount.current = true;
	}, [filter, internalValue, reset]);

	const valueLabel = getLabel(option);

	const visibleText =
		(filter === undefined || visible === AnimatedVisibility.HIDDEN) && (valueLabel || placeholder || typeof placeholder === 'string');

	const handleClick = useStableCallback((event: MouseEvent) => {
		// A keyboard click (Space keyup) arrives after the keydown already opened the list.
		if (event.detail === 0) {
			return;
		}

		if (visible === AnimatedVisibility.VISIBLE) {
			return hide();
		}

		innerRef.current?.focus();
		return show();
	});

	return (
		<SelectBox is='div' layout='regular' animated invalid={!!error} disabled={disabled} ref={containerRef} onClick={handleClick} {...props}>
			<SelectWrapper collapsed={!!visibleText}>
				{visibleText &&
					(RenderSelected ? (
						<RenderSelected
							role='option'
							value={getValue(option)}
							label={valueLabel}
							key={getValue(option)}
							onClick={internalChangedByClick}
						/>
					) : (
						<SelectItem placeholder={!valueLabel}>{visibleText}</SelectItem>
					))}
				<Anchor
					ref={anchorRef}
					id={anchorId}
					aria-label={ariaLabel}
					aria-labelledby={ariaLabelledBy}
					aria-describedby={ariaDescribedBy}
					aria-invalid={ariaInvalid}
					autoFocus={autoFocus}
					disabled={disabled ?? false}
					onClick={show}
					onBlur={hide}
					onKeyDown={handleKeyDown}
					onKeyUp={handleKeyUp}
				>
					{!value ? option || placeholder : null}
				</Anchor>
				<SelectAddon>
					<Icon name={visible === AnimatedVisibility.VISIBLE ? 'chevron-up' : addonIcon || 'chevron-down'} size='x20' />
				</SelectAddon>
			</SelectWrapper>
			<PositionAnimated visible={visible} anchor={containerRef} width='anchor'>
				<_Options
					aria-labelledby={anchorId}
					filter={filter}
					options={filteredOptions}
					onSelect={internalChangedByClick}
					renderItem={renderItem}
					cursor={cursor}
					customEmpty={customEmpty}
				/>
			</PositionAnimated>
		</SelectBox>
	);
}

export default SelectLegacy;

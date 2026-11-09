import { useStableCallback, useMergedRefs } from '@rocket.chat/fuselage-hooks';
import type {
	AllHTMLAttributes,
	ChangeEvent,
	ComponentType,
	FocusEvent,
	MouseEvent,
	MouseEventHandler,
	ReactNode,
	RefAttributes,
} from 'react';
import { useEffect, useRef, useMemo, useState, useId } from 'react';

import { AnimatedVisibility } from '../AnimatedVisibility/index.js';
import { Chip } from '../Chip/index.js';
import { Icon } from '../Icon/index.js';
import { useCursor, Options, type OptionType } from '../Options/index.js';
import { PositionAnimated } from '../PositionAnimated/index.js';
import SelectBox from '../Select/SelectBox.js';
import AutoCompleteAddon from './AutoCompleteAddon.js';
import AutoCompleteGroup from './AutoCompleteGroup.js';
import AutoCompleteInput from './AutoCompleteInput.js';

export type AutoCompleteOption<TLabel> = {
	value: string;
	label: TLabel;
};

const getSelected = <TLabel,>(value: string | string[] | undefined, options: AutoCompleteOption<TLabel>[]) => {
	if (!value) {
		return [];
	}
	return typeof value === 'string'
		? options.filter((option) => option.value === value)
		: options?.filter((option) => value.includes(option.value));
};

const isSelectedValid =
	<TLabel,>(value: string | string[] | undefined) =>
	(selected: AutoCompleteOption<TLabel>) => {
		if (!value) {
			return false;
		}

		return typeof value === 'string' ? selected.value === value : value.includes(selected.value);
	};

/**
 * @deprecated Use `SelectFilteredProps` or `MultiSelectFilteredProps` instead.
 */
export type AutoCompleteProps<TLabel = ReactNode> = Omit<AllHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'is' | 'style'> & {
	filter: string;
	setFilter?: (filter: string) => void;
	options?: AutoCompleteOption<TLabel>[];
	renderSelected?: ComponentType<{
		selected: AutoCompleteOption<TLabel>;
		onRemove?: (event: MouseEvent<HTMLButtonElement>) => void;
	}>;
	onChange: (value: string | string[]) => void;
	renderItem?: ComponentType<{
		role?: string;
		label: TLabel;
		value: string;
		selected?: boolean;
		focus?: boolean;
		onMouseDown: MouseEventHandler;
	}>;
	renderEmpty?: ComponentType<{
		customEmpty?: string;
	}>;
	placeholder?: string;
	error?: boolean;
	disabled?: boolean;
	multiple?: boolean;
	value?: string | string[];
} & RefAttributes<HTMLInputElement>;

/**
 * An input for selection of options.
 *
 * @deprecated Use `SelectFiltered` or `MultiSelectFiltered` instead.
 */
function AutoComplete<TLabel = ReactNode>({
	ref,
	value,
	filter,
	setFilter,
	options = [],
	renderItem,
	renderSelected: RenderSelected,
	onChange,
	renderEmpty,
	placeholder,
	error,
	disabled,
	multiple,
	onBlur: onBlurAction = () => undefined,
	...props
}: AutoCompleteProps<TLabel>) {
	const innerRef = useRef<HTMLInputElement>(null);
	const mergedRefs = useMergedRefs(ref, innerRef);
	const containerRef = useRef<HTMLElement>(null);

	const [selected, setSelected] = useState(() => getSelected(value, options) || []);
	const [syncedValue, setSyncedValue] = useState(value);
	if (value !== syncedValue) {
		setSyncedValue(value);
		setSelected(selected.filter(isSelectedValid(value)));
	}

	const handleSelect = useStableCallback(([newValue]: OptionType<string, TLabel>) => {
		if (selected.some((item) => item.value === newValue)) {
			hide();
			return;
		}

		if (multiple) {
			setSelected([...selected, ...getSelected(newValue, options)]);
			onChange([...(value || []), newValue]);
		} else {
			setSelected(getSelected(newValue, options));
			onChange(newValue);
		}

		setFilter?.('');
		hide();
	});

	const handleRemove = useStableCallback((event: MouseEvent<HTMLButtonElement>) => {
		event.stopPropagation();
		event.preventDefault();

		const filtered = selected.filter((item) => item.value !== event.currentTarget.value);

		const filteredValue = multiple && Array.isArray(value) ? value?.filter((item) => item !== event.currentTarget.value) || [] : '';

		setSelected(filtered);
		onChange(filteredValue);
		hide();
	});

	const memoizedOptions = useMemo(() => options.map(({ value, label }): OptionType<string, TLabel> => [value, label]), [options]);

	const firstSelectedIndex = useMemo(() => options.findIndex((option) => selected[0]?.value === option.value), [options, selected]);

	const [cursor, handleKeyDown, , reset, [optionsAreVisible, hide, show]] = useCursor(firstSelectedIndex, memoizedOptions, handleSelect);

	const handleOnBlur = useStableCallback((event: FocusEvent<HTMLInputElement>) => {
		hide();
		onBlurAction(event);
	});

	useEffect(reset, [filter, reset]);

	const generatedId = useId();
	const inputId = props.id ?? generatedId;

	return (
		<SelectBox
			is='div'
			layout='regular'
			family='rcx-autocomplete'
			animated
			invalid={!!error}
			disabled={disabled}
			ref={containerRef}
			onClick={useStableCallback(() => innerRef.current?.focus())}
		>
			<AutoCompleteGroup>
				<AutoCompleteInput
					ref={mergedRefs}
					onChange={useStableCallback((e: ChangeEvent<HTMLInputElement>) => setFilter?.(e.currentTarget.value))}
					onBlur={handleOnBlur}
					onFocus={show}
					onKeyDown={handleKeyDown}
					placeholder={optionsAreVisible === AnimatedVisibility.HIDDEN || !value ? placeholder : undefined}
					value={filter}
					disabled={disabled}
					{...props}
					id={inputId}
				/>
				{selected.map((itemSelected) =>
					RenderSelected ? (
						<RenderSelected key={itemSelected.value} selected={itemSelected} onRemove={handleRemove} />
					) : (
						<Chip key={itemSelected.value} value={itemSelected.value} onClick={handleRemove}>
							{itemSelected.label as ReactNode}
						</Chip>
					),
				)}
			</AutoCompleteGroup>
			<AutoCompleteAddon>
				<Icon name={optionsAreVisible === AnimatedVisibility.VISIBLE ? 'cross' : 'magnifier'} size='x20' />
			</AutoCompleteAddon>
			<PositionAnimated visible={optionsAreVisible} anchor={containerRef} width='anchor'>
				<Options
					aria-labelledby={inputId}
					onSelect={handleSelect}
					renderItem={renderItem}
					renderEmpty={renderEmpty}
					cursor={cursor}
					options={memoizedOptions}
				/>
			</PositionAnimated>
		</SelectBox>
	);
}

export default AutoComplete;

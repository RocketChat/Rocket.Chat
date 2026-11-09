import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { type ElementType, useState, useRef, useId } from 'react';

import { prevent } from '../../helpers/prevent.js';
import { AnimatedVisibility } from '../AnimatedVisibility/index.js';
import { Icon } from '../Icon/index.js';
import type { OptionType, SelectOption, SelectProps } from '../index.js';
import { Option } from '../Option/index.js';
import { useVisible } from '../Options/useVisible.js';
import { OptionsPaginated } from '../OptionsPaginated/index.js';
import { PositionAnimated } from '../PositionAnimated/index.js';
import SelectAddon from '../Select/SelectAddon.js';
import SelectBox from '../Select/SelectBox.js';
import SelectFocus from '../Select/SelectFocus.js';
import SelectItem from '../Select/SelectItem.js';
import SelectWrapper from '../Select/SelectWrapper.js';

export type PaginatedOptionType = {
	value: string | number;
	label: string;
};

export type PaginatedSelectProps = Omit<SelectProps, 'options'> & {
	anchor?: ElementType;
	options: PaginatedOptionType[];
	withTitle?: boolean;
	endReached?: (index: number) => void;
	setFilter?: (value: string | undefined | number) => void;
};

export const PaginatedSelect = ({
	value,
	withTitle,
	filter,
	'setFilter': _setFilter,
	error,
	disabled,
	options = [],
	'anchor': Anchor = SelectFocus,
	onChange = () => undefined,
	placeholder,
	'renderOptions': _Options = OptionsPaginated,
	renderItem = Option,
	endReached,
	id,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	'aria-invalid': ariaInvalid,
	...props
}: PaginatedSelectProps) => {
	const [internalValue, setInternalValue] = useState(value);

	const currentValue = value !== undefined ? value : internalValue;

	const option = options.find((option) => option?.value === currentValue);

	const [visible, hide, show] = useVisible();

	const internalChangedByClick = useStableCallback(([value]: OptionType) => {
		setInternalValue(value);
		onChange(value as SelectOption[0]); // FIXME
		hide();
	});

	const ref = useRef<HTMLInputElement>(null);

	const containerRef = useRef<HTMLElement>(null);

	const generatedId = useId();
	const anchorId = id ?? generatedId;

	const valueLabel = option?.label;

	const isUnfilteredOrHidden = filter === undefined || visible === AnimatedVisibility.HIDDEN;

	const visibleText = isUnfilteredOrHidden ? valueLabel || placeholder : undefined;

	const handleClick = useStableCallback(() => {
		if (visible === AnimatedVisibility.VISIBLE) {
			return hide();
		}
		if (ref?.current) {
			ref.current.focus();
			return show();
		}
	});

	return (
		<SelectBox is='div' layout='regular' animated invalid={!!error} disabled={disabled} ref={containerRef} onClick={handleClick} {...props}>
			<SelectWrapper collapsed={!!visibleText}>
				{visibleText && (
					<SelectItem placeholder={!valueLabel} emphasis='medium'>
						{visibleText}
					</SelectItem>
				)}
				<Anchor
					disabled={disabled}
					rcx-input-box--undecorated
					filter={filter}
					ref={ref}
					aria-haspopup='listbox'
					id={anchorId}
					aria-label={ariaLabel}
					aria-labelledby={ariaLabelledBy}
					aria-describedby={ariaDescribedBy}
					aria-invalid={ariaInvalid}
					onClick={show}
					onBlur={hide}
				/>
				<SelectAddon>
					<Icon name={visible === AnimatedVisibility.VISIBLE ? 'chevron-up' : 'chevron-down'} size='x20' />
				</SelectAddon>
			</SelectWrapper>
			<PositionAnimated visible={visible} anchor={containerRef} width='anchor'>
				<_Options
					withTitle={withTitle}
					role='listbox'
					aria-labelledby={anchorId}
					filter={filter}
					options={options}
					onSelect={internalChangedByClick}
					endReached={endReached}
					onMouseDown={prevent}
					renderItem={renderItem}
				/>
			</PositionAnimated>
		</SelectBox>
	);
};

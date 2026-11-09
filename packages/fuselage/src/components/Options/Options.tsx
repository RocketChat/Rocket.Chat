import type { ComponentType, MouseEventHandler, ReactNode } from 'react';
import { useId, useLayoutEffect, useMemo, useRef } from 'react';

import { prevent } from '../../helpers/prevent.js';
import { ItemDivider } from '../Item/index.js';
import { Option, OptionHeader } from '../Option/index.js';
import { PopoverSurface } from '../PopoverSurface/index.js';
import { Scrollable } from '../Scrollable/index.js';
import OptionsEmpty from './OptionsEmpty.js';
import OptionsList from './OptionsList.js';
import OptionsRoot, { type OptionsRootProps } from './OptionsRoot.js';
import type { OptionType } from './OptionType.js';

export type OptionsProps<TValue extends string | number = string | number, TLabel = ReactNode> = Omit<OptionsRootProps, 'onSelect'> & {
	/** How tall the list grows before it scrolls: 144px unless stated, 200px, or as tall as its options. */
	maxHeight?: 'x144' | 'x200' | 'max-content';
	multiple?: boolean;
	options: OptionType<TValue, TLabel>[];
	cursor: number;
	renderItem?: ComponentType<{
		id?: string;
		role?: string;
		label: TLabel;
		value: TValue;
		selected?: boolean;
		focus?: boolean;
		disabled?: boolean;
		onMouseDown: MouseEventHandler;
	}>;
	renderEmpty?: ComponentType<{
		customEmpty?: string;
	}>;
	onSelect: (option: OptionType<TValue, TLabel>) => void;
	customEmpty?: string;
};

/**
 * An input for selection of options.
 */
function Options<TValue extends string | number = string | number, TLabel = ReactNode>({
	maxHeight,
	multiple,
	'renderEmpty': EmptyComponent = OptionsEmpty,
	options,
	cursor,
	'renderItem': OptionComponent = Option,
	onSelect,
	customEmpty,
	id,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledBy,
	...props
}: OptionsProps<TValue, TLabel>) {
	const liRef = useRef<HTMLElement>(null);
	const optionIdPrefix = useId();

	useLayoutEffect(() => {
		if (!liRef.current) {
			return;
		}
		const { current } = liRef;
		const li = current.querySelector<HTMLElement>(`[id="${optionIdPrefix}-${cursor}"]`);
		if (!li) {
			return;
		}
		if (li.offsetTop + li.clientHeight > current.scrollTop + current.clientHeight || li.offsetTop - li.clientHeight < current.scrollTop) {
			current.scrollTop = li.offsetTop;
		}
	}, [cursor, optionIdPrefix]);

	const activeType = options[cursor]?.[4];
	const activeDescendant =
		options[cursor] && activeType !== 'heading' && activeType !== 'divider' ? `${optionIdPrefix}-${cursor}` : undefined;

	const optionsMemoized = useMemo(
		() =>
			options.map(([value, label, selected, disabled, type, url], i) => {
				switch (type) {
					case 'heading':
						return <OptionHeader key={value}>{label}</OptionHeader>;
					case 'divider':
						return <ItemDivider key={value} is='li' aria-hidden />;
					default:
						return (
							<OptionComponent
								id={`${optionIdPrefix}-${i}`}
								role='option'
								label={label}
								onMouseDown={(e) => {
									if (disabled) return;

									prevent(e);
									onSelect([value, label, selected, disabled, type, url]);
								}}
								key={value}
								value={value}
								selected={!!selected}
								disabled={disabled}
								focus={cursor === i}
							/>
						);
				}
			}),
		[options, cursor, onSelect, OptionComponent, optionIdPrefix],
	);

	return (
		<OptionsRoot {...props}>
			<PopoverSurface>
				<Scrollable vertical smooth>
					<OptionsList
						ref={liRef}
						is='ol'
						cap={maxHeight ?? 'x144'}
						modifiers={maxHeight && maxHeight !== 'x144' ? [maxHeight] : []}
						onMouseDown={prevent}
						onClick={prevent}
						aria-multiselectable={!!multiple}
						role='listbox'
						id={id}
						aria-label={ariaLabel}
						aria-labelledby={ariaLabelledBy}
						aria-activedescendant={activeDescendant}
					>
						{!options.length && <EmptyComponent customEmpty={customEmpty} />}
						{optionsMemoized}
					</OptionsList>
				</Scrollable>
			</PopoverSurface>
		</OptionsRoot>
	);
}

export default Options;

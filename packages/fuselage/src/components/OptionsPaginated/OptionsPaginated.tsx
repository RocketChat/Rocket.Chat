import { useStableCallback, useDebouncedState } from '@rocket.chat/fuselage-hooks';
import type { ComponentType, ElementType, MouseEvent, ReactNode, Ref, RefAttributes } from 'react';
import { Virtuoso } from 'react-virtuoso';

import { Empty } from './Empty.js';
import { prevent } from '../../helpers/prevent.js';
import { AnimatedVisibility } from '../AnimatedVisibility/index.js';
import { CheckOption, Option } from '../Option/index.js';
import OptionsRoot, { type OptionsRootProps } from '../Options/OptionsRoot.js';
import { PopoverSurface } from '../PopoverSurface/index.js';

export type OptionsPaginatedProps = Omit<OptionsRootProps, 'ref' | 'onSelect'> &
	RefAttributes<Element> & {
		multiple?: boolean;
		options: { value: string | number; label: string; selected?: boolean }[];
		cursor: number;
		withTitle?: boolean;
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
		renderEmpty?: ElementType<object>;
		onSelect: (option: [unknown, string]) => void;
		endReached?: (start?: number, end?: number) => void;
	};

export { CheckOption, Empty };

/**
 * An input for selection of options.
 */
export function OptionsPaginated({
	ref,
	withTitle,
	multiple,
	renderEmpty: EmptyComponent = Empty,
	options,
	cursor,
	renderItem: OptionComponent = Option,
	onSelect,
	endReached,
	...props
}: OptionsPaginatedProps) {
	const OptionsComponentWithData = ({ index, data }: { index: number; data: OptionsPaginatedProps['options'][0] }) => {
		const { value, label, selected } = data;
		return (
			<OptionComponent
				{...(withTitle && { title: label })}
				index={index}
				role='option'
				label={label}
				onMouseDown={(e) => {
					prevent(e);
					onSelect([value, label]);
					return false;
				}}
				key={value}
				value={value}
				selected={!!selected}
				focus={cursor === index || undefined} // FIXME: undefined???
			/>
		);
	};

	return (
		<OptionsRoot {...props} ref={ref as Ref<HTMLElement>}>
			<PopoverSurface>
				{!options.length ? (
					<EmptyComponent />
				) : (
					<Virtuoso
						endReached={endReached}
						style={{ height: '144px' }}
						totalCount={options.length}
						data={options}
						// TODO Add a scroller element
						// components={{ Scroller: ScrollableContentWrapper }}
						itemContent={(index, data) => <OptionsComponentWithData index={index} data={data} />}
					/>
				)}
			</PopoverSurface>
		</OptionsRoot>
	);
}

export const useVisible = (initialVisibility = AnimatedVisibility.HIDDEN) => {
	const [visible, setVisible] = useDebouncedState(initialVisibility, 10);
	const hide = useStableCallback(() => setVisible(AnimatedVisibility.HIDDEN));
	const show = useStableCallback(() => setVisible(AnimatedVisibility.VISIBLE));

	return [visible, hide, show];
};

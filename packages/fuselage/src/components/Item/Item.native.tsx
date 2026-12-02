import type { AllHTMLAttributes, ElementType, MouseEvent, RefAttributes } from 'react';
import { useMemo } from 'react';

import { Box } from '../Box';
import { ItemContext } from './ItemContext';
import type { ItemInset } from './types';
import { useIdRegistry } from './useIdRegistry';

export type ItemProps = {
	is?: ElementType;
	inset?: ItemInset;
	insetBlock?: ItemInset;
	divided?: boolean;
	align?: 'center' | 'start';
	hoverable?: boolean;
	selected?: boolean;
	highlighted?: boolean;
	focused?: boolean;
	focusVisible?: boolean;
	disabled?: boolean;
	variant?: 'danger';
	multiline?: boolean;
	interactive?: boolean;
	grabbable?: boolean;
	dragging?: boolean;
	dropIndicator?: 'before' | 'after';
	dropTarget?: 'available' | 'active';
	dropDisabled?: boolean;
	dropped?: boolean;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is' | 'selected' | 'disabled'> &
	RefAttributes<HTMLElement>;

const insetInline: Record<string, number> = { sm: 4, md: 8, lg: 20 };
const insetBlockScale: Record<string, number> = { sm: 4, md: 8, lg: 12 };
const basePadding = 4;

const skipRegistration = () => () => undefined;

const Item = ({
	is: Tag = 'div',
	align = 'center',
	multiline,
	disabled,
	className: _className,
	onClick,
	children,
	inset,
	insetBlock,
	divided: _divided,
	hoverable: _hoverable,
	selected: _selected,
	highlighted: _highlighted,
	focused: _focused,
	focusVisible: _focusVisible,
	variant: _variant,
	interactive: _interactive,
	grabbable: _grabbable,
	dragging: _dragging,
	dropIndicator: _dropIndicator,
	dropTarget: _dropTarget,
	dropDisabled: _dropDisabled,
	dropped: _dropped,
	...props
}: ItemProps) => {
	const [descriptionIds, registerDescription] = useIdRegistry();
	const [titleIds, registerTitle] = useIdRegistry();

	const isMenuItem = !!props.role?.startsWith('menuitem');

	const contextValue = useMemo(
		() => ({ descriptionIds, registerDescription, registerTitle: isMenuItem ? registerTitle : skipRegistration }),
		[descriptionIds, registerDescription, registerTitle, isMenuItem],
	);

	const ariaLabelledBy = isMenuItem ? (props['aria-labelledby'] ?? (titleIds.join(' ') || undefined)) : props['aria-labelledby'];

	const ariaDescribedBy = isMenuItem
		? [props['aria-describedby'], ...descriptionIds].filter(Boolean).join(' ') || undefined
		: props['aria-describedby'];

	const handleClick = onClick
		? (event: MouseEvent<HTMLElement>) => {
				if (disabled) {
					return;
				}
				onClick(event);
			}
		: undefined;

	const ph = basePadding + (inset ? (insetInline[inset] ?? 0) : 0);
	const pv = basePadding + (insetBlockScale[insetBlock ?? inset ?? ''] ?? 0);

	return (
		<ItemContext.Provider value={contextValue}>
			<Box
				is={Tag}
				{...props}
				flexDirection='row'
				alignItems={align === 'start' ? 'flex-start' : 'center'}
				gap={multiline ? 'x8' : 'x4'}
				paddingHorizontal={ph}
				paddingVertical={pv}
				aria-labelledby={ariaLabelledBy}
				aria-describedby={ariaDescribedBy}
				onClick={handleClick}
			>
				{children}
			</Box>
		</ItemContext.Provider>
	);
};

export default Item;

import { isWeb, styled, View } from '@tamagui/web';
import type { AllHTMLAttributes, ElementType, MouseEvent, ReactNode, RefAttributes } from 'react';
import { isValidElement, useMemo } from 'react';

import ItemContent from './ItemContent';
import { ItemContext } from './ItemContext';
import { countLines, forEachSlot } from './lines';
import type { TamaguiSpreadProps } from './tamaguiCompat';
import type { ItemInset } from './types';
import { useIdRegistry } from './useIdRegistry';
import { cx, cxx } from '../../helpers/composeClassNames';
import { prependClassName } from '../../helpers/prependClassName';

export const holdsLines = (children: ReactNode, content: ElementType = ItemContent) => {
	let held = false;
	forEachSlot(children, (child) => {
		held ||= isValidElement<{ children?: ReactNode }>(child) && child.type === content && countLines(child.props.children) > 1;
	});
	return held;
};

export type ItemProps = {
	/**
	 * The element to render. Use `li` inside a list; set `role` for listbox options or menu items.
	 */
	is?: ElementType;
	/**
	 * Adds space between the row edge and its first and last slots.
	 */
	inset?: ItemInset;
	/**
	 * Adds space above and below the slots, for rows that read as separate entries, such as messages in a panel's list.
	 */
	insetBlock?: ItemInset;
	/**
	 * Draws a rule along the row's bottom edge, for lists whose rows need a line between them.
	 */
	divided?: boolean;
	/**
	 * Aligns the slots to the top edge, so a tall avatar sits above a multi-line body. Slots center by default.
	 */
	align?: 'center' | 'start';
	/**
	 * Shows the hover surface even when the row has no click target, as for rows whose content is interactive.
	 */
	hoverable?: boolean;
	selected?: boolean;
	/**
	 * Emphasizes the title, icon, description and meta, as for unread rooms.
	 */
	highlighted?: boolean;
	/**
	 * Shows the hover surface for a virtual cursor, such as a listbox's active descendant.
	 */
	focused?: boolean;
	/**
	 * Shows the focus ring for focus a script moves, such as a menu's, where the browser's `:focus-visible` also matches on hover.
	 * Once set, it replaces `:focus-visible` for the row.
	 */
	focusVisible?: boolean;
	/**
	 * Dims the row and ignores clicks. Set the matching ARIA state through props.
	 */
	disabled?: boolean;
	/**
	 * Marks the row as the one being edited, as a message whose text is in the composer.
	 */
	editing?: boolean;
	variant?: 'danger' | 'success' | 'warning';
	/**
	 * Declares that the content takes two lines, which widens the gap, without waiting for the browser to match the content.
	 */
	multiline?: boolean;
	/**
	 * Declares that the row reacts to the pointer, without waiting for the browser to find a link, button or option.
	 */
	interactive?: boolean;
	/**
	 * Shows the grab cursor on the whole row, for rows dragged without an `ItemDragHandle`.
	 */
	grabbable?: boolean;
	/**
	 * Dims the row while a copy of it is being dragged.
	 */
	dragging?: boolean;
	/**
	 * Draws the line where a dragged row would land, on this row's top (`before`) or bottom (`after`) edge.
	 */
	dropIndicator?: 'before' | 'after';
	/**
	 * Marks the row as a place a dragged row goes into, such as a folder: `available` while a drag that could land on it is
	 * under way, `active` while the pointer is over it.
	 */
	dropTarget?: 'available' | 'active';
	/**
	 * Marks the row as hovered by a drag that cannot land on it.
	 */
	dropDisabled?: boolean;
	/**
	 * Flashes the row once, where a dragged or keyboard-moved row has just landed.
	 */
	dropped?: boolean;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is' | 'selected' | 'disabled'> &
	RefAttributes<HTMLElement>;

const StyledItem = styled(View, {
	render: 'div',
	flexDirection: 'row',
	alignItems: 'center',
	gap: '$space.x4',
	padding: '$space.x4',
	minWidth: 0,
	variants: {
		alignStart: { true: { alignItems: 'flex-start' } },
		multiline: { true: { gap: '$space.x8' } },
		inset: {
			none: {},
			sm: { paddingHorizontal: '$space.x8' },
			md: { paddingHorizontal: '$space.x12' },
			lg: { paddingHorizontal: '$space.x24' },
		},
		insetBlock: {
			none: {},
			sm: { paddingVertical: '$space.x8' },
			md: { paddingVertical: '$space.x12' },
			lg: { paddingVertical: '$space.x16' },
		},
	} as const,
});

const skipRegistration = () => () => undefined;

/**
 * A list row composed from slots: media, icon, content and actions.
 */
const Item = ({
	is: Tag = 'div',
	inset = 'none',
	insetBlock = 'none',
	divided,
	align = 'center',
	hoverable,
	selected,
	highlighted,
	focused,
	focusVisible,
	disabled,
	editing,
	variant,
	multiline,
	interactive,
	grabbable,
	dragging,
	dropIndicator,
	dropTarget,
	dropDisabled,
	dropped,
	className,
	onClick,
	children,
	...props
}: ItemProps) => {
	const [descriptionIds, registerDescription] = useIdRegistry();
	const [titleIds, registerTitle] = useIdRegistry();

	const isMenuItem = !!props.role?.startsWith('menuitem');

	const contextValue = useMemo(
		() => ({
			descriptionIds,
			registerDescription,
			registerTitle: isMenuItem ? registerTitle : skipRegistration,
			highlighted: !!highlighted,
			grabbable: !!grabbable,
			dragging: !!dragging,
			wide: false,
		}),
		[descriptionIds, registerDescription, registerTitle, isMenuItem, highlighted, grabbable, dragging],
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

	const pressProps = isWeb ? { onClick: handleClick } : { onPress: handleClick as () => void };

	return (
		<ItemContext.Provider value={contextValue}>
			<StyledItem
				// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
				{...(props as TamaguiSpreadProps)}
				// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
				{...(typeof Tag === 'string' && Tag !== 'div' && { tag: Tag })}
				alignStart={align === 'start'}
				multiline={!!multiline}
				inset={inset}
				insetBlock={insetBlock}
				aria-labelledby={ariaLabelledBy}
				aria-describedby={ariaDescribedBy}
				className={prependClassName(
					cx(
						cxx('rcx-item')({
							[`inset-${inset}`]: inset !== 'none',
							[`inset-block-${insetBlock}`]: insetBlock !== 'none',
							'divided': !!divided,
							[`align-${align}`]: align !== 'center',
							'hoverable': !!hoverable,
							'clickable': !!onClick,
							'interactive': !!interactive,
							'multiline': !!multiline,
							'selected': !!selected,
							'highlighted': !!highlighted,
							'focused': !!focused,
							'focus-managed': focusVisible !== undefined,
							'focus-visible': !!focusVisible,
							'disabled': !!disabled,
							'editing': !!editing,
							'danger': variant === 'danger',
							'grabbable': !!grabbable,
							'dragging': !!dragging,
							'drop': dropIndicator ?? false,
							'drop-target': dropTarget ?? false,
							'drop-disabled': !!dropDisabled,
							'dropped': !!dropped,
						}),
						className,
					),
					'rcx-box rcx-box--full',
				)}
				// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
				{...pressProps}
			>
				{children}
			</StyledItem>
		</ItemContext.Provider>
	);
};

export default Item;

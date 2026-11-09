import { SidebarItemCol } from './SidebarItemCol.js';
import { cx } from '../../../helpers/composeClassNames.js';
import { holdsLines } from '../../Item/Item.js';
import { Item, type ItemAttributes, type ItemProps } from '../../Item/index.js';

export type SidebarItemProps = {
	selected?: boolean;
	/**
	 * Emphasizes the row, such as a room with unread messages.
	 */
	highlighted?: boolean;
	/**
	 * Shows the row as a listbox's active descendant.
	 */
	focused?: boolean;
	/**
	 * Shows the focus ring for an active descendant reached from the keyboard.
	 */
	focusVisible?: boolean;
	level?: number;
	/**
	 * The row element. The default anchor makes the whole row a link.
	 * For a row with menus or buttons, pass `div` and put a `SidebarItemLink` inside `SidebarItemTitle`.
	 */
	is?: ItemProps['is'];
} & Pick<ItemProps, 'dragging' | 'dropIndicator' | 'dropDisabled' | 'interactive'> &
	ItemAttributes;

/**
 * A sidebar row. It renders an `Item`, so its content can also be composed from `Item` parts.
 */
export const SidebarItem = ({
	selected,
	highlighted,
	focused,
	focusVisible,
	level = 1,
	className,
	children,
	interactive,
	is = 'a',
	href,
	target,
	rel,
	download,
	...props
}: SidebarItemProps) => {
	const isContainer = is !== 'a';

	return (
		<Item
			{...props}
			{...(!isContainer && { href, target, rel, download })}
			is={is}
			inset='md'
			insetBlock={level === 2 ? 'sm' : undefined}
			selected={selected}
			highlighted={highlighted}
			focused={focused}
			focusVisible={focusVisible}
			interactive={interactive ?? isContainer}
			multiline={holdsLines(children, SidebarItemCol) || undefined}
			className={cx(
				'rcx-sidebar-item',
				!!selected && 'rcx-sidebar-item--selected',
				!!level && `rcx-sidebar-item--level-${level}`,
				className,
			)}
		>
			{children}
		</Item>
	);
};

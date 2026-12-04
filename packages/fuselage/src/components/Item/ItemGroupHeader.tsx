import { styled, View } from '@tamagui/web';
import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import type { TamaguiSpreadProps } from './tamaguiCompat';
import type { ItemInset } from './types';
import { cx, cxx } from '../../helpers/composeClassNames';
import { prependClassName } from '../../helpers/prependClassName';

export type ItemGroupHeaderProps = {
	/**
	 * The element to render. Inside an `ItemGroup` rendered as `ul`, pass `li` with `aria-hidden`:
	 * the title still names the list, and the list reports only its rows.
	 * A header with interactive content, such as a collapse button, goes outside the list.
	 */
	is?: ElementType;
	/**
	 * Aligns the header with the rows below it. Use the same value as their `Item`.
	 */
	inset?: ItemInset;
	/**
	 * Adds space above and below the title, as `Item`'s `insetBlock` does for a row.
	 */
	insetBlock?: ItemInset;
	/**
	 * Pins the header to the top of its scroll container, painted with the surface it sits on so rows that scroll under it stay hidden.
	 */
	sticky?: boolean;
	/**
	 * Whether the header has interactive content, such as a collapse button.
	 */
	interactive?: boolean;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const StyledItemGroupHeader = styled(View, {
	render: 'div',
	flexDirection: 'row',
	alignItems: 'center',
	variants: {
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

/**
 * The label row of a group, such as Favorites, Recent or Moderators. It holds an `ItemGroupTitle` and optional trailing content.
 */
const ItemGroupHeader = ({
	is: Tag = 'div',
	inset = 'none',
	insetBlock = 'none',
	sticky,
	interactive,
	className,
	...props
}: ItemGroupHeaderProps) => (
	<StyledItemGroupHeader
		// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
		{...(props as TamaguiSpreadProps)}
		// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
		{...(typeof Tag === 'string' && Tag !== 'div' && { tag: Tag })}
		inset={inset}
		insetBlock={insetBlock}
		className={prependClassName(
			cx(
				cxx('rcx-item-group-header')({
					[`inset-${inset}`]: inset !== 'none',
					[`inset-block-${insetBlock}`]: insetBlock !== 'none',
					sticky: !!sticky,
					interactive: !!interactive,
				}),
				className,
			),
			'rcx-box rcx-box--full',
		)}
	/>
);

export default ItemGroupHeader;

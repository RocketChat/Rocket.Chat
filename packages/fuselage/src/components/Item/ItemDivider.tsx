import { styled, View } from '@tamagui/web';
import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import type { TamaguiSpreadProps } from './tamaguiCompat';
import type { ItemInset } from './types';
import { cx, cxx } from '../../helpers/composeClassNames';
import { prependClassName } from '../../helpers/prependClassName';

export type ItemDividerProps = {
	/**
	 * The element to render. Inside an `ItemGroup` rendered as `ul`, pass `li` with `aria-hidden`.
	 * Add `role='separator'` where the divider should be announced, as between menu sections.
	 */
	is?: ElementType;
	/**
	 * Aligns the line with the content of the rows. Without it, the line spans the full width.
	 */
	inset?: ItemInset;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const StyledItemDivider = styled(View, {
	render: 'div',
	height: 1,
});

/**
 * The divider between groups, menu sections, or a header and its rows.
 */
const ItemDivider = ({ is: Tag = 'div', inset = 'none', className, children, ...props }: ItemDividerProps) => (
	<StyledItemDivider
		// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
		{...(props as TamaguiSpreadProps)}
		// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
		{...(typeof Tag === 'string' && Tag !== 'div' && { tag: Tag })}
		className={prependClassName(
			cx(
				cxx('rcx-item-divider')({
					[`inset-${inset}`]: inset !== 'none',
				}),
				className,
			),
			'rcx-box rcx-box--full',
		)}
	>
		{children}
	</StyledItemDivider>
);

export default ItemDivider;

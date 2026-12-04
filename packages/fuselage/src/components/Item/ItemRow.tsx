import { styled, View } from '@tamagui/web';
import type { AllHTMLAttributes, ElementType, ReactNode, RefAttributes } from 'react';

import { ItemRowContext } from './ItemContext';
import type { TamaguiSpreadProps } from './tamaguiCompat';
import { prependClassName } from '../../helpers/prependClassName';

export type ItemRowProps = {
	is?: ElementType;
	children?: ReactNode;
	fixedHeight?: boolean;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const StyledItemRow = styled(View, {
	render: 'div',
	flexDirection: 'row',
	alignItems: 'center',
	gap: '$space.x4',
	minWidth: 0,
});

/**
 * A horizontal line inside `ItemContent`, such as a title with a timestamp or a description with a badge.
 */
const flexibleRow = { fixedHeight: false };
const fixedRow = { fixedHeight: true };

const ItemRow = ({ is = 'div', fixedHeight, className, children, ...props }: ItemRowProps) => (
	<ItemRowContext.Provider value={fixedHeight ? fixedRow : flexibleRow}>
		<StyledItemRow
			// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
			{...(props as TamaguiSpreadProps)}
			// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
			{...(typeof is === 'string' && is !== 'div' && { tag: is })}
			className={prependClassName(className, 'rcx-box rcx-box--full rcx-item__row')}
		>
			{children}
		</StyledItemRow>
	</ItemRowContext.Provider>
);

export default ItemRow;

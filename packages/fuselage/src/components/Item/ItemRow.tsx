import { styled, View } from '@tamagui/web';
import type { AllHTMLAttributes, ElementType, ReactNode, RefAttributes } from 'react';

import { prependClassName } from '../../helpers/prependClassName';
import { ItemRowContext } from './ItemContext';
import type { TamaguiSpreadProps } from './tamaguiCompat';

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
			{...(props as TamaguiSpreadProps)}
			{...(typeof is === 'string' && is !== 'div' && { tag: is })}
			className={prependClassName(className, 'rcx-box rcx-box--full rcx-item__row')}
		>
			{children}
		</StyledItemRow>
	</ItemRowContext.Provider>
);

export default ItemRow;

import { styled, View } from '@tamagui/web';
import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import { prependClassName } from '../../helpers/prependClassName';
import type { TamaguiSpreadProps } from './tamaguiCompat';

export type ItemRowProps = {
	is?: ElementType;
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
const ItemRow = ({ is = 'div', className, ...props }: ItemRowProps) => (
	<StyledItemRow
		{...(props as TamaguiSpreadProps)}
		{...(typeof is === 'string' && is !== 'div' && { tag: is })}
		className={prependClassName(className, 'rcx-box rcx-box--full rcx-item__row')}
	/>
);

export default ItemRow;

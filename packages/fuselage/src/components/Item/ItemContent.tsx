import { styled, View } from '@tamagui/web';
import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import type { TamaguiSpreadProps } from './tamaguiCompat';
import { prependClassName } from '../../helpers/prependClassName';

export type ItemContentProps = {
	is?: ElementType;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const StyledItemContent = styled(View, {
	render: 'div',
	flexDirection: 'column',
	flexGrow: 1,
	flexShrink: 1,
	flexBasis: 0,
	minWidth: 0,
});

/**
 * The flexible, truncating column that holds the title and description, or one `ItemRow` per line.
 */
const ItemContent = ({ is = 'div', className, children, ...props }: ItemContentProps) => (
	<StyledItemContent
		// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
		{...(props as TamaguiSpreadProps)}
		// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
		{...(typeof is === 'string' && is !== 'div' && { tag: is })}
		className={prependClassName(className, 'rcx-box rcx-box--full rcx-item__content')}
	>
		{children}
	</StyledItemContent>
);

export default ItemContent;

import { isWeb, styled, View } from '@tamagui/web';
import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import type { TamaguiSpreadProps } from './tamaguiCompat';
import { cx, cxx } from '../../helpers/composeClassNames';
import { prependClassName } from '../../helpers/prependClassName';

export type ItemActionsProps = {
	is?: ElementType;
	/**
	 * `hover` hides the actions until the row is hovered, holds focus or has an expanded menu.
	 * They stay in the tab order, and touch screens always show them.
	 */
	reveal?: 'always' | 'hover';
	justify?: 'start' | 'end';
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const StyledItemActions = styled(View, {
	render: 'div',
	flexDirection: 'row',
	alignItems: 'center',
	flexShrink: 0,
});

const StyledActionsInner = styled(View, {
	render: 'div',
});

/**
 * The trailing buttons, icon buttons or menu trigger of an `Item` or `ItemGroupHeader`.
 * Placed as a direct child it spans every row; placed inside an `ItemRow` it only takes space from that row.
 */
const ItemActions = ({ is: Tag = 'div', reveal = 'always', justify = 'start', className, children, ...props }: ItemActionsProps) => (
	<StyledItemActions
		// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
		{...(props as TamaguiSpreadProps)}
		// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
		{...(typeof Tag === 'string' && Tag !== 'div' && { tag: Tag })}
		className={prependClassName(cx(cxx('rcx-item__actions')({ 'reveal-hover': reveal === 'hover' }), className), 'rcx-box rcx-box--full')}
	>
		{isWeb && reveal === 'hover' ? <StyledActionsInner className='rcx-item__actions-inner'>{children}</StyledActionsInner> : children}
	</StyledItemActions>
);

export default ItemActions;

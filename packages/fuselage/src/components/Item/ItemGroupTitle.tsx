import { styled, Text } from '@tamagui/web';
import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';
import { useEffect, useId } from 'react';

import { useItemGroupContext } from './ItemGroupContext';
import type { TamaguiSpreadProps } from './tamaguiCompat';
import { cx } from '../../helpers/composeClassNames';
import { prependClassName } from '../../helpers/prependClassName';

export type ItemGroupTitleProps = {
	/**
	 * The element to render. Use a heading level, or `button` when the owner makes the group collapsible.
	 */
	is?: ElementType;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const StyledItemGroupTitle = styled(Text, {
	render: 'div',
	fontFamily: '$body',
	fontSize: '$fontScale.c2.fontSize',
	lineHeight: '$fontScale.c2.lineHeight',
	fontWeight: '$fontScale.c2.fontWeight',
	letterSpacing: '$fontScale.c2.letterSpacing',
});

/**
 * The text of an `ItemGroupHeader`. Inside an `ItemGroup`, it becomes the group's accessible name.
 */
const ItemGroupTitle = ({ is: Tag = 'div', id: propId, className, type, ...props }: ItemGroupTitleProps) => {
	const generatedId = useId();
	const id = propId ?? generatedId;
	const { registerTitle } = useItemGroupContext();

	useEffect(() => registerTitle(id), [id, registerTitle]);

	return (
		<StyledItemGroupTitle
			// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
			{...(props as TamaguiSpreadProps)}
			// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
			{...(typeof Tag === 'string' && Tag !== 'div' && { tag: Tag })}
			// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
			{...(Tag === 'button' && { type: type ?? 'button' })}
			id={id}
			className={prependClassName(cx('rcx-item-group-title', className), 'rcx-box rcx-box--full')}
		/>
	);
};

export default ItemGroupTitle;

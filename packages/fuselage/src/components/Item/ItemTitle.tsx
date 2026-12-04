import { isWeb, styled, Text } from '@tamagui/web';
import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';
import { useEffect, useId } from 'react';

import { useItemContext } from './ItemContext';
import type { TamaguiSpreadProps } from './tamaguiCompat';
import { prependClassName } from '../../helpers/prependClassName';

export type ItemTitleProps = {
	is?: ElementType;
	/**
	 * Set to `false` to wrap long text instead of ending it in an ellipsis.
	 */
	truncate?: boolean;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const StyledItemTitle = styled(Text, {
	render: 'div',
	flexGrow: 1,
	flexShrink: 1,
	minWidth: 0,
	overflow: 'hidden',
	variants: {
		wrap: { true: { overflow: 'visible' } },
	} as const,
});

/**
 * The main label of an `Item`. It truncates with an ellipsis.
 */
const ItemTitle = ({ is: Tag = 'div', id: propId, truncate = true, className, ...props }: ItemTitleProps) => {
	const generatedId = useId();
	const id = propId ?? generatedId;
	const { registerTitle } = useItemContext();

	useEffect(() => registerTitle(id), [id, registerTitle]);

	return (
		<StyledItemTitle
			// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
			{...(props as TamaguiSpreadProps)}
			// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
			{...(typeof Tag === 'string' && Tag !== 'div' && { tag: Tag })}
			// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
			{...(!isWeb && truncate && { numberOfLines: 1 })}
			id={id}
			wrap={!truncate}
			className={prependClassName(
				className,
				truncate ? 'rcx-box rcx-box--full rcx-item__title' : 'rcx-box rcx-box--full rcx-item__title rcx-item__title--wrap',
			)}
		/>
	);
};

export default ItemTitle;

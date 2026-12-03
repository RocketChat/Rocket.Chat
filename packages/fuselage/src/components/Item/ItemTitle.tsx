import { isWeb, styled, Text } from '@tamagui/web';
import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';
import { useEffect, useId } from 'react';

import { useItemContext } from './ItemContext';
import { prependClassName } from '../../helpers/prependClassName';
import type { TamaguiSpreadProps } from './tamaguiCompat';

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
			{...(props as TamaguiSpreadProps)}
			{...(typeof Tag === 'string' && Tag !== 'div' && { tag: Tag })}
			{...(!isWeb && truncate && { numberOfLines: 1 })}
			id={id}
			wrap={!truncate}
			className={prependClassName(className, truncate ? 'rcx-box rcx-box--full rcx-item__title' : 'rcx-box rcx-box--full rcx-item__title rcx-item__title--wrap')}
		/>
	);
};

export default ItemTitle;

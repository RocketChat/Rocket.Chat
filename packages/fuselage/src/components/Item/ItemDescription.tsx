import { isWeb, styled, Text } from '@tamagui/web';
import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import { cx, cxx } from '../../helpers/composeClassNames';
import { prependClassName } from '../../helpers/prependClassName';
import { fontScale, styledText } from '../../tamagui.tokens';
import type { TamaguiSpreadProps } from './tamaguiCompat';

export type ItemDescriptionProps = {
	is?: ElementType;
	/**
	 * Places the description right after the title, as with a username after a name.
	 * In narrow lists it moves to its own line.
	 */
	inline?: boolean;
	/**
	 * Set to `false` to wrap long text instead of ending it in an ellipsis.
	 */
	truncate?: boolean;
	/**
	 * `large` uses the title's text size, for a status or any line that should read as much as the title.
	 */
	size?: 'default' | 'large';
} & Omit<AllHTMLAttributes<HTMLElement>, 'is' | 'size'> &
	RefAttributes<HTMLElement>;

const StyledItemDescription = styled(Text, {
	render: 'div',
	flexGrow: 1,
	flexShrink: 1,
	flexBasis: 'auto',
	minWidth: 0,
	overflow: 'hidden',
	...styledText(fontScale.c1),
	color: '$rcx-font-secondary-info',
	variants: {
		wrap: { true: { overflow: 'visible' } },
		large: { true: { ...styledText(fontScale.p2) } },
	} as const,
});

const ItemDescription = ({ is, inline, truncate = true, size = 'default', className, ...props }: ItemDescriptionProps) => {
	const tag = is ?? (inline ? 'span' : 'div');

	return (
		<StyledItemDescription
			{...(props as TamaguiSpreadProps)}
			{...(typeof tag === 'string' && tag !== 'div' && { tag })}
			{...(!isWeb && truncate && { numberOfLines: 1 })}
			wrap={!truncate}
			large={size === 'large'}
			className={prependClassName(
				cx(cxx('rcx-item__description')({ inline: !!inline, wrap: !truncate, large: size === 'large' }), className),
				'rcx-box rcx-box--full',
			)}
		/>
	);
};

export default ItemDescription;

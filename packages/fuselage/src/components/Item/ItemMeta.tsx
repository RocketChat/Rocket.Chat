import { styled, Text } from '@tamagui/web';
import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import type { TamaguiSpreadProps } from './tamaguiCompat';
import { prependClassName } from '../../helpers/prependClassName';
import { fontScale, styledText } from '../../tamagui.tokens';

export type ItemMetaProps = {
	is?: ElementType;
	/**
	 * Lets longer trailing text, such as a command description, shrink and end in an ellipsis.
	 */
	truncate?: boolean;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const StyledItemMeta = styled(Text, {
	render: 'span',
	flexShrink: 0,
	flexGrow: 0,
	...styledText(fontScale.c1),
	color: '$rcx-font-secondary-info',
	variants: {
		truncate: { true: { overflow: 'hidden', flexShrink: 1, flexGrow: 0, minWidth: 0 } },
	} as const,
});

/**
 * Short trailing text, such as a timestamp, count or file size. It never truncates unless `truncate` is set.
 */
const ItemMeta = ({ is = 'span', truncate, className, ...props }: ItemMetaProps) => (
	<StyledItemMeta
		// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
		{...(props as TamaguiSpreadProps)}
		// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
		{...(typeof is === 'string' && is !== 'span' && { tag: is })}
		truncate={!!truncate}
		className={prependClassName(
			className,
			truncate ? 'rcx-box rcx-box--full rcx-item__meta rcx-item__meta--truncate' : 'rcx-box rcx-box--full rcx-item__meta',
		)}
	/>
);

export default ItemMeta;

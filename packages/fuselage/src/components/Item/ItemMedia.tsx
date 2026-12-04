import { styled, View } from '@tamagui/web';
import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import type { TamaguiSpreadProps } from './tamaguiCompat';
import { prependClassName } from '../../helpers/prependClassName';

export type ItemMediaProps = {
	is?: ElementType;
	/**
	 * `icon` centers its child in a 20px box, for icons and status bullets.
	 */
	variant?: 'default' | 'icon' | 'slot';
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const StyledItemMedia = styled(View, {
	render: 'div',
	alignItems: 'center',
	justifyContent: 'center',
	flexShrink: 0,
	flexGrow: 0,
	variants: {
		icon: { true: { width: 20, height: 20 } },
		slot: { true: { minWidth: 20, minHeight: 20 } },
	} as const,
});

/**
 * The leading avatar, icon or thumbnail of an `Item`. Its box fits its child, so the child's size sets the row height.
 */
const ItemMedia = ({ is = 'div', variant = 'default', className, ...props }: ItemMediaProps) => (
	<StyledItemMedia
		// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
		{...(props as TamaguiSpreadProps)}
		// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
		{...(typeof is === 'string' && is !== 'div' && { tag: is })}
		icon={variant === 'icon'}
		slot={variant === 'slot'}
		className={prependClassName(
			className,
			variant === 'icon' ? 'rcx-box rcx-box--full rcx-item__media rcx-item__media--icon' : 'rcx-box rcx-box--full rcx-item__media',
		)}
	/>
);

export default ItemMedia;

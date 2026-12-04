import { styled, View } from '@tamagui/web';
import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';
import { useEffect, useId } from 'react';

import { useItemContext } from './ItemContext';
import type { TamaguiSpreadProps } from './tamaguiCompat';
import { prependClassName } from '../../helpers/prependClassName';

export type ItemIconProps = {
	is?: ElementType;
	/**
	 * Names what the icon conveys, such as "Private channel" or "Away".
	 * The label also describes the row's `ItemLink`, or the row itself when it is a menu item. Without it, the icon is decorative.
	 */
	label?: string;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is' | 'label'> &
	RefAttributes<HTMLElement>;

const StyledItemIcon = styled(View, {
	render: 'div',
	alignItems: 'center',
	justifyContent: 'center',
	flexShrink: 0,
	flexGrow: 0,
	width: 20,
	height: 20,
});

/**
 * A 20px slot for the room type icon or a user status, placed before the title.
 */
const ItemIcon = ({ is: Tag = 'div', label, id: propId, className, ...props }: ItemIconProps) => {
	const generatedId = useId();
	const id = propId ?? generatedId;
	const { registerDescription } = useItemContext();

	useEffect(() => {
		if (!label) {
			return undefined;
		}

		return registerDescription(id);
	}, [id, label, registerDescription]);

	const a11yProps = label ? { 'role': 'img' as const, 'aria-label': label } : { 'aria-hidden': true as const };

	return (
		<StyledItemIcon
			// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
			{...a11yProps}
			// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
			{...(props as TamaguiSpreadProps)}
			// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
			{...(typeof Tag === 'string' && Tag !== 'div' && { tag: Tag })}
			id={id}
			className={prependClassName(className, 'rcx-box rcx-box--full rcx-item__icon')}
		/>
	);
};

export default ItemIcon;

import { isWeb, styled, View } from '@tamagui/web';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, RefAttributes } from 'react';

import { useItemContext } from './ItemContext';
import type { TamaguiSpreadProps } from './tamaguiCompat';
import { cx } from '../../helpers/composeClassNames';
import { prependClassName } from '../../helpers/prependClassName';

type ItemLinkAnchorProps = {
	is?: 'a';
	href: string;
} & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> &
	RefAttributes<HTMLAnchorElement>;

type ItemLinkButtonProps = {
	is: 'button';
} & ButtonHTMLAttributes<HTMLButtonElement> &
	RefAttributes<HTMLButtonElement>;

export type ItemLinkProps = ItemLinkAnchorProps | ItemLinkButtonProps;

const StyledItemLinkAnchor = styled(View, {
	render: 'a',
});

const StyledItemLinkButton = styled(View, {
	render: 'button',
});

/**
 * The primary target of an `Item`. It covers the whole row, so actions sit beside it instead of inside it.
 */
const ItemLink = (props: ItemLinkProps) => {
	const { descriptionIds } = useItemContext();

	const ariaDescribedBy = [props['aria-describedby'], ...descriptionIds].filter(Boolean).join(' ') || undefined;

	if (props.is === 'button') {
		const { is: _is, className, type, children, ...rest } = props;

		return (
			<StyledItemLinkButton
				// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
				{...(rest as TamaguiSpreadProps)}
				// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
				{...(isWeb && { type: type ?? 'button' })}
				aria-describedby={ariaDescribedBy}
				className={prependClassName(cx('rcx-item__link', className), 'rcx-box rcx-box--full')}
			>
				{children}
			</StyledItemLinkButton>
		);
	}

	const { is: _is, className, children, ...rest } = props;

	return (
		<StyledItemLinkAnchor
			// oxlint-disable-next-line rocket.chat/render-element-spread -- Tamagui styled frame requires prop spread
			{...(rest as TamaguiSpreadProps)}
			aria-describedby={ariaDescribedBy}
			className={prependClassName(cx('rcx-item__link', className), 'rcx-box rcx-box--full')}
		>
			{children}
		</StyledItemLinkAnchor>
	);
};

export default ItemLink;

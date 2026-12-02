import type { AnchorHTMLAttributes, ButtonHTMLAttributes, RefAttributes } from 'react';

import { Box } from '../Box';
import { useItemContext } from './ItemContext';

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

const ItemLink = (props: ItemLinkProps) => {
	const { descriptionIds } = useItemContext();
	const ariaDescribedBy = [props['aria-describedby'], ...descriptionIds].filter(Boolean).join(' ') || undefined;

	const { is, className: _className, ...rest } = props as ItemLinkAnchorProps & { is?: string };

	return <Box is={is ?? 'a'} {...rest} aria-describedby={ariaDescribedBy} />;
};

export default ItemLink;

import type { Ref } from 'react';

import type {
	ContextualbarContentContract,
	ContextualbarContract,
	ContextualbarFooterContract,
	ContextualbarHeaderContract,
	ContextualbarSectionContract,
	ContextualbarSkeletonContentContract,
	ContextualbarTitleContract,
} from './Contextualbar.contract.js';
import type { WebInteractionHandlers } from '../../helpers/pickWebInteractionHandlers.js';
import type { WebDivPressAlias, WebProps } from '../../types/WebAttributes.js';

// The bar and its content take a ref to any element, which a div, being one, can safely receive
export const divRef = (ref: Ref<HTMLElement> | undefined) => ref as Ref<HTMLDivElement> | undefined;

type Titled = { title?: string };

export type WebContextualbarProps = WebProps<ContextualbarContract, HTMLElement> &
	WebDivPressAlias &
	WebInteractionHandlers<HTMLDivElement> &
	Titled;

export type WebContextualbarHeaderProps = WebProps<ContextualbarHeaderContract, HTMLDivElement> & Titled;

export type WebContextualbarContentProps = WebProps<ContextualbarContentContract, HTMLElement> & Titled;

export type WebContextualbarSectionProps = WebProps<ContextualbarSectionContract, HTMLDivElement> & Titled;

export type WebContextualbarFooterProps = WebProps<ContextualbarFooterContract, HTMLDivElement> & Titled;

export type WebContextualbarTitleProps = WebProps<ContextualbarTitleContract, HTMLHeadingElement> &
	Titled &
	(
		| { dangerouslySetInnerHTML?: undefined }
		| {
				/** Sanitized markup for the title, in place of `children`. */
				dangerouslySetInnerHTML: { __html: string };
				children?: undefined;
		  }
	);

export type WebContextualbarSkeletonContentProps = WebProps<ContextualbarSkeletonContentContract, HTMLDivElement>;

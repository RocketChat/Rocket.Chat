import type { CSSProperties, DialogHTMLAttributes, HTMLAttributes, ImgHTMLAttributes, Ref } from 'react';

import type { ElementProps } from '../../types/ElementProps.js';
import type { IconProps } from '../Icon/index.js';

// The parts of the modal take the whole attribute set of their element, as they did as Boxes, but no `style`: a frame
// cannot take one it does not know at build time.

/** A Fuselage size (`x480`) or a length in pixels. */
export type ModalSize = `x${number}` | number;

type WebElementProps<TElement extends Element, TAttributes = HTMLAttributes<TElement>> = Omit<ElementProps<TElement, TAttributes>, 'style'>;

export type ModalProps = Omit<WebElementProps<Element, DialogHTMLAttributes<HTMLDialogElement>>, 'onSubmit'> & {
	/** A fixed width, for content that needs it instead of the default fluid one. */
	width?: ModalSize;
	/** A fixed height, for content that has no intrinsic height (e.g. an iframe). */
	height?: ModalSize;
	/** A maximum height, past which the content scrolls, for content taller than the default limit allows. */
	maxHeight?: ModalSize;
	/** Hides the modal while keeping it, and its state, mounted. */
	hidden?: boolean;
	/** Turns the modal's surface into a form that calls this handler when it is submitted, so a `type='submit'` button inside it confirms the modal. The modal prevents the browser's own submission. */
	onSubmit?: () => void;
	/** The `id` of the form the modal renders when `onSubmit` is given, for controls outside of it that point at it with `form`. */
	formId?: string;
};

export type ModalBackdropProps = WebElementProps<HTMLDivElement> & {
	/** Drops the overlay colour, for a backdrop that only catches events or stacks over another one. */
	transparent?: boolean;
	/** Covers its positioned container instead of the viewport. */
	contained?: boolean;
};

export type ModalHeaderProps = WebElementProps<HTMLElement>;

export type ModalHeaderTextProps = WebElementProps<HTMLDivElement>;

export type ModalTitleProps = WebElementProps<HTMLHeadingElement>;

export type ModalTaglineProps = WebElementProps<HTMLDivElement> & {
	/** Mutes the tagline, so it reads as a category above the title. */
	subtle?: boolean;
};

export type ModalIconProps = WebElementProps<HTMLDivElement> & {
	name: IconProps['name'];
	size?: IconProps['size'];
	/** Tints the icon with the status it stands for. */
	variant?: 'danger' | 'warning' | 'info' | 'success';
	/** Aligns the icon with the end of the header instead of its centre, for a header taller than one line. */
	align?: 'center' | 'end';
};

export type ModalHeroImageProps = WebElementProps<HTMLImageElement, ImgHTMLAttributes<HTMLImageElement>> & {
	/** The rendered width, which the `width` attribute alone cannot set over the fluid default. */
	width?: ModalSize;
	/** The rendered height, which the `height` attribute alone cannot set over the fluid default. */
	height?: ModalSize;
};

export type ModalContentProps = WebElementProps<HTMLDivElement> & {
	onScrollContent?: ((touching: { top: boolean }) => void) | undefined;
	/** Stretches the content to the modal's height and closes the modal itself, for content that brings its own footer. */
	fill?: boolean;
};

export type ModalFooterProps = WebElementProps<HTMLDivElement> & {
	/** Spreads the actions apart instead of packing them at the end, for a footer with content on its start side. */
	justify?: 'end' | 'space-between';
};

export type ModalFooterAnnotationProps = WebElementProps<HTMLDivElement>;

/** A size of a modal part as CSS: a Fuselage size in `rem`, a number in pixels. */
export const modalLength = (size: ModalSize | undefined): string | undefined => {
	if (size === undefined) return undefined;
	if (typeof size === 'number') return `${size}px`;
	return `${Number(size.slice(1)) / 16}rem`;
};

/** The sizes a consumer gives a part, which only exist at run time. */
export const modalSizes = (sizes: { width?: ModalSize; height?: ModalSize; maxHeight?: ModalSize }): CSSProperties => {
	const style: CSSProperties = {};
	if (sizes.width !== undefined) style.width = modalLength(sizes.width);
	if (sizes.height !== undefined) style.height = modalLength(sizes.height);
	if (sizes.maxHeight !== undefined) style.maxHeight = modalLength(sizes.maxHeight);
	return style;
};

// The modal takes a ref to any element, as it did as a Box, which the dialog, being one, can safely receive
export const dialogRef = (ref: Ref<Element> | undefined) => ref as Ref<HTMLDialogElement> | undefined;

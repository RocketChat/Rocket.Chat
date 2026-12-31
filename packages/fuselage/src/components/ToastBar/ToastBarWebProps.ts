import type { ComponentProps } from 'react';

// The bar takes the whole attribute set of its `div`, as it did, but no `style`: a frame cannot take one it does not
// know at build time.
export type ToastBarProgressProps = {
	/**
	 * Seconds the bar takes to fill.
	 */
	time?: number;
	/**
	 * Holds the bar where it is, as while the pointer is over the toast.
	 */
	paused?: boolean;
} & Omit<ComponentProps<'div'>, 'is' | 'style'>;

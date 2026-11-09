import type { DisplayContract } from '../../types/Display.contract.js';

export type TextFontScale = 'hero' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'p1' | 'p1m' | 'p1b' | 'p2' | 'p2m' | 'p2b' | 'c1' | 'c2' | 'micro';

/** A semantic text or status font token. */
export type TextColor =
	| 'white'
	| 'disabled'
	| 'annotation'
	| 'hint'
	| 'secondary-info'
	| 'default'
	| 'titles-labels'
	| 'info'
	| 'danger'
	| 'pure-black'
	| 'pure-white'
	| 'status-font-on-info'
	| 'status-font-on-primary'
	| 'status-font-on-success'
	| 'status-font-on-warning'
	| 'status-font-on-warning-2'
	| 'status-font-on-danger'
	| 'status-font-on-service-1'
	| 'status-font-on-service-2';

export type TextContract = DisplayContract & {
	/** The size, weight and line height; without it, the text takes the ones around it. */
	fontScale?: TextFontScale;
	/** The colour; without it, the text takes the colour around it. */
	color?: TextColor;
	/** Keeps the text on one line, cut with an ellipsis when it does not fit. */
	truncate?: boolean;
	/** Wraps a word too long for its line, such as a link, instead of letting it overflow. */
	breakWords?: boolean;
};

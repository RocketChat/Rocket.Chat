import type { ContainerContract } from '../../types/Container.contract.js';

/** A step of the spacing scale, by name or as its number of pixels; `6` and `22` are the steps off the scale a caller sets. */
export type StackGap = 'x4' | 'x8' | 'x12' | 'x16' | 'x20' | 'x24' | 'x32' | 'x40' | 4 | 6 | 8 | 12 | 16 | 20 | 22 | 24 | 32 | 40;

export type StackContract = ContainerContract & {
	direction?: 'row' | 'column';
	/** The space between the children. */
	gap?: StackGap;
	align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline';
	justify?: 'start' | 'center' | 'end' | 'space-between';
	wrap?: boolean;
	grow?: boolean;
};

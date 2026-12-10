import type { IconButtonContract } from '../Button/IconButton.contract.js';

export type StepperButtonContract = Omit<
	IconButtonContract,
	'variant' | 'size' | 'pressed' | 'color' | 'badge' | 'badgePosition' | 'aria-label' | 'aria-labelledby'
> &
	({ 'aria-label': string } | { 'aria-labelledby': string });

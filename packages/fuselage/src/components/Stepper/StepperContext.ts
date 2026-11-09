import { createContext } from 'react';

import type { StepperSize } from './Stepper.contract.js';

export type { StepperSize };

/** A button of the stepper, as the group finds the one to hand the focus to. */
export type StepperButtonEntry = {
	/** The segment the button sits in. */
	index: number;
	disabled: boolean;
	/** Moves the focus to the button; false when the button has no element to focus yet. */
	focus(): boolean;
};

export type StepperContextValue = {
	size: StepperSize;
	/** The id of the `StepperValue`, which describes every button of the group. */
	valueId: string | undefined;
	/** Makes `id` the value that describes the buttons; the returned function withdraws it. */
	registerValue: (id: string) => () => void;
	/** Adds a button to the ones the focus can be handed to; the returned function withdraws it. */
	registerButton: (button: StepperButtonEntry) => () => void;
	/**
	 * Moves the focus from `button` to the enabled button of the group closest to it, preferring the one after it. A
	 * button that mounts in the same commit takes it with `claimFocus` once it can.
	 */
	handOffFocus: (button: StepperButtonEntry) => void;
	/** Moves the focus to `button` when a hand-off of the same commit left it waiting for it. */
	claimFocus: (button: StepperButtonEntry) => void;
};

export const StepperContext = createContext<StepperContextValue>({
	size: 'small',
	valueId: undefined,
	registerValue: () => () => undefined,
	registerButton: () => () => undefined,
	handOffFocus: () => undefined,
	claimFocus: () => undefined,
});

/** The index of the segment a part of the stepper sits in. */
export const StepperSegmentContext = createContext(0);

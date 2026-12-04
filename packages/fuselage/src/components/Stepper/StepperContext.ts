import { createContext } from 'react';

import type { StepperSize } from './Stepper.contract';

export type { StepperSize };

/** A button of the stepper, as the group finds the one to hand the focus to. */
export type StepperButtonEntry = {
	/** The segment the button sits in. */
	index: number;
	disabled: boolean;
	focus(): void;
};

export type StepperContextValue = {
	size: StepperSize;
	/** The id of the `StepperValue`, which describes every button of the group. */
	valueId: string | undefined;
	/** Makes `id` the value that describes the buttons; the returned function withdraws it. */
	registerValue: (id: string) => () => void;
	/** Adds a button to the ones the focus can be handed to; the returned function withdraws it. */
	registerButton: (button: StepperButtonEntry) => () => void;
	/** The enabled button of the group closest to `button`, preferring the one after it. */
	nearestEnabledButton: (button: StepperButtonEntry) => StepperButtonEntry | undefined;
};

export const StepperContext = createContext<StepperContextValue>({
	size: 'small',
	valueId: undefined,
	registerValue: () => () => undefined,
	registerButton: () => () => undefined,
	nearestEnabledButton: () => undefined,
});

/** The index of the segment a part of the stepper sits in. */
export const StepperSegmentContext = createContext(0);

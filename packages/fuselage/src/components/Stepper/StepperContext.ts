import { createContext } from 'react';

export type StepperSize = 'small' | 'medium' | 'large';

export type StepperContextValue = {
	size: StepperSize;
	/** The id of the `StepperValue`, which describes every button of the group. */
	valueId: string | undefined;
	/** Makes `id` the value that describes the buttons; the returned function withdraws it. */
	registerValue: (id: string) => () => void;
};

export const StepperContext = createContext<StepperContextValue>({
	size: 'small',
	valueId: undefined,
	registerValue: () => () => undefined,
});

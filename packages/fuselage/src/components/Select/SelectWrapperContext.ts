import { createContext } from 'react';

/** Whether the filter of a select is there, and whether it is disabled. */
export type SelectFieldState = 'enabled' | 'disabled' | undefined;

export type SelectWrapperContextValue = {
	/** Whether the value of the select shows in place of its control, which then takes no room. */
	collapsed: boolean;
	field: SelectFieldState;
	/** Tells the row its filter is there, and in which state, or that it left. */
	reportField: (state: SelectFieldState) => void;
};

/** The row of a select, which its control and its addon look to. */
export const SelectWrapperContext = createContext<SelectWrapperContextValue>({
	collapsed: false,
	field: undefined,
	reportField: () => undefined,
});

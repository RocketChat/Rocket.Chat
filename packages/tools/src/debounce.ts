export type DebouncedFunction<TArgs extends unknown[]> = {
	(...args: TArgs): void;
	cancel: () => void;
};

/**
 * Delays `fn` until `wait` milliseconds have passed without another call, then runs it once with the latest arguments.
 * The result of `fn` is discarded; `cancel` drops the pending call.
 */
export const debounce = <TArgs extends unknown[]>(fn: (...args: TArgs) => unknown, wait: number): DebouncedFunction<TArgs> => {
	let timeout: ReturnType<typeof setTimeout> | undefined;

	const debounced = (...args: TArgs): void => {
		clearTimeout(timeout);
		timeout = setTimeout(() => fn(...args), wait);
	};

	return Object.assign(debounced, { cancel: () => clearTimeout(timeout) });
};

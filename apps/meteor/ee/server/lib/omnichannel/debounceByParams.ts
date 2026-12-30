import { debounce } from '@rocket.chat/tools';
import mem from 'mem';

/** Debounces `func` separately for each distinct first argument. */
export function memoizeDebounce<F extends (...args: any[]) => any>(func: F, wait = 0): (...args: Parameters<F>) => void {
	const debounceMemo = mem((..._args: Parameters<F>) => debounce(func, wait));

	return (...args) => debounceMemo(...args)(...args);
}

import { renderHook, act } from './testing.js';
import { useLocalStorage } from './useStorage.js';

it('returns a default value', () => {
	const { result } = renderHook(() => useLocalStorage('value-key', 'value-default'));

	const [value] = result.current;
	expect(value).toStrictEqual('value-default');
});

it('returns a new value', () => {
	const { result } = renderHook(() => useLocalStorage('value-key', 'value-default'));
	const [, setValue] = result.current;

	act(() => {
		setValue('value-new');
	});

	const [value] = result.current;
	expect(value).toStrictEqual('value-new');
});

it('reads and updates the new key without changing the previous key', () => {
	const { result, rerender } = renderHook((key: string) => useLocalStorage(key, 0), { initialProps: 'counter-b' });

	act(() => {
		result.current[1](20);
	});
	rerender('counter-a');
	act(() => {
		result.current[1](10);
	});

	rerender('counter-b');
	expect(result.current[0]).toBe(20);

	act(() => {
		result.current[1]((value) => value + 1);
	});
	expect(result.current[0]).toBe(21);

	rerender('counter-a');
	expect(result.current[0]).toBe(10);
});

it('uses the current fallback when switching to a missing key', () => {
	const { result, rerender } = renderHook(({ key, fallback }) => useLocalStorage(key, fallback), {
		initialProps: { key: 'first', fallback: 10 },
	});

	rerender({ key: 'missing', fallback: 0 });
	expect(result.current[0]).toBe(0);
});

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

it('resets to fallback value when storage is cleared', () => {
	const { result } = renderHook(() => useLocalStorage('value-key', 'value-default'));
	const [, setValue] = result.current;

	act(() => {
		setValue('value-new');
	});
	expect(result.current[0]).toStrictEqual('value-new');

	act(() => {
		window.dispatchEvent(
			new StorageEvent('storage', {
				key: null,
				storageArea: window.localStorage,
			}),
		);
	});

	expect(result.current[0]).toStrictEqual('value-default');
});

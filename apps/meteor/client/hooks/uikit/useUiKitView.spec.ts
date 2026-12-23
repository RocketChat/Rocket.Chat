import { withoutFieldError } from './useUiKitView';

describe('withoutFieldError', () => {
	it('drops the changed field from a list of errors and keeps the others', () => {
		expect(withoutFieldError([{ 'q:1': 'Required', 'q:2': 'Required' }, { 'q:1': 'Too long' }], 'q:1')).toEqual([{ 'q:2': 'Required' }]);
	});

	it('drops the changed field from an errors object', () => {
		expect(withoutFieldError({ 'q:1': 'Required', 'q:2': 'Required' }, 'q:1')).toEqual({ 'q:2': 'Required' });
	});

	it('leaves errors for other fields, and no errors, untouched', () => {
		const errors = { 'q:2': 'Required' };
		expect(withoutFieldError(errors, 'q:1')).toBe(errors);
		expect(withoutFieldError(undefined, 'q:1')).toBeUndefined();
	});
});

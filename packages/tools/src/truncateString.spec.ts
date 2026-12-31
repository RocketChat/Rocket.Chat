import { truncateString } from './truncateString.js';

describe('truncateString', () => {
	it('should return the original string when shorter than or equal to maxLength', () => {
		expect(truncateString('hello', 5)).toBe('hello');
		expect(truncateString('hello', 10)).toBe('hello');
		expect(truncateString('', 5)).toBe('');
	});

	it('should truncate and append ellipsis by default', () => {
		expect(truncateString('hello world', 8)).toBe('hello...');
	});

	it('should truncate without ellipsis when shouldAddEllipses is false', () => {
		expect(truncateString('hello world', 8, false)).toBe('hello wo');
	});

	it('should omit ellipsis when maxLength is 3 or less', () => {
		expect(truncateString('hello', 3)).toBe('hel');
		expect(truncateString('hello', 2)).toBe('he');
		expect(truncateString('hello', 1)).toBe('h');
	});

	it('should return an empty string when maxLength is zero or negative', () => {
		expect(truncateString('hello', 0)).toBe('');
		expect(truncateString('hello', -1)).toBe('');
		expect(truncateString('hello', -5, false)).toBe('');
		expect(truncateString('', -1)).toBe('');
	});
});

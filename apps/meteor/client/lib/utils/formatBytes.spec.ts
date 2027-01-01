import { formatBytes } from './formatBytes';

describe('formatBytes', () => {
	it.each([
		[0, '0 Bytes'],
		[1023, '1023 Bytes'],
		[1024, '1 KB'],
		[1048575, '1 MB'],
		[1048576, '1 MB'],
		[1073741823, '1 GB'],
	])('should format %i bytes with 2 decimals as %s', (bytes, expected) => {
		expect(formatBytes(bytes, 2)).toBe(expected);
	});

	it('should move to the next unit when rounding without decimals reaches 1024', () => {
		expect(formatBytes(1048575)).toBe('1 MB');
	});

	it('should stay in the largest unit when there is no next one', () => {
		expect(formatBytes(1024 ** 6 - 1024 ** 3)).toBe('1024 PB');
	});
});

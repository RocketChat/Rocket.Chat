import { initialMatrixDeviceName } from './MatrixDeviceName.js';

it.each([
	[
		'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
		'Chrome on macOS',
	],
	['Firefox/136.0', 'Firefox on unknown OS'],
	['Example/1.0 (Windows NT 10.0; Win64; x64)', 'unknown browser on Windows'],
	['Example/1.0', 'unknown browser on unknown OS'],
])('uses only the browser and OS names for %s', (userAgent, expected) => {
	expect(initialMatrixDeviceName(userAgent)).toBe(expected);
});

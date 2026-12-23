import UAParser from 'ua-parser-js';

export function initialMatrixDeviceName(userAgent: string): string {
	const parser = new UAParser(userAgent);
	const browser = parser.getBrowser().name || 'unknown browser';
	const os = parser.getOS().name || 'unknown OS';
	return `${browser} on ${os === 'Mac OS' ? 'macOS' : os}`;
}

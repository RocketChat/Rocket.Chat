const DEFAULT_RETRY_AFTER_MS = 60_000;
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

export function parseRetryAfterMs(header: string | null, now = Date.now()): number {
	const value = header?.trim();
	if (!value) {
		return DEFAULT_RETRY_AFTER_MS;
	}

	if (/^\d+$/.test(value)) {
		return Math.min(Number(value) * 1000, MAX_TIMEOUT_MS);
	}

	if (/[a-z]/i.test(value) && !Number.isNaN(Date.parse(value))) {
		return Math.min(Math.max(0, Date.parse(value) - now), MAX_TIMEOUT_MS);
	}

	return DEFAULT_RETRY_AFTER_MS;
}

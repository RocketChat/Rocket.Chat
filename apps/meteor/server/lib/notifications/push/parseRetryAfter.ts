const DEFAULT_RETRY_AFTER_MS = 60_000;
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

const HTTP_DATE = /^[A-Za-z]{3}, \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/;

export function parseRetryAfterMs(header: string | null, now = Date.now()): number {
	const value = header?.trim();

	if (!value) {
		return DEFAULT_RETRY_AFTER_MS;
	}

	if (/^\d+$/.test(value)) {
		return Math.min(Number(value) * 1000, MAX_TIMEOUT_MS);
	}

	if (HTTP_DATE.test(value)) {
		const date = Date.parse(value);

		if (!Number.isNaN(date)) {
			return Math.min(Math.max(0, date - now), MAX_TIMEOUT_MS);
		}
	}

	return DEFAULT_RETRY_AFTER_MS;
}

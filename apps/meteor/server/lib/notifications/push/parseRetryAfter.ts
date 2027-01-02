const DEFAULT_RETRY_AFTER_MS = 60_000;
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

const IMF_FIXDATE = /^[A-Za-z]{3}, \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/;
const RFC_850_DATE = /^[A-Za-z]+, \d{2}-[A-Za-z]{3}-\d{2} \d{2}:\d{2}:\d{2} GMT$/;
const ASCTIME_DATE = /^[A-Za-z]{3} [A-Za-z]{3} {1,2}\d{1,2} \d{2}:\d{2}:\d{2} \d{4}$/;

export function parseRetryAfterMs(header: string | null, now = Date.now()): number {
	const value = header?.trim();

	if (!value) {
		return DEFAULT_RETRY_AFTER_MS;
	}

	if (/^\d+$/.test(value)) {
		return Math.min(Number(value) * 1000, MAX_TIMEOUT_MS);
	}

	let date: number | undefined;

	if (IMF_FIXDATE.test(value) || RFC_850_DATE.test(value)) {
		date = Date.parse(value);
	} else if (ASCTIME_DATE.test(value)) {
		date = Date.parse(`${value} GMT`);
	}

	if (date !== undefined && !Number.isNaN(date)) {
		return Math.min(Math.max(0, date - now), MAX_TIMEOUT_MS);
	}

	return DEFAULT_RETRY_AFTER_MS;
}

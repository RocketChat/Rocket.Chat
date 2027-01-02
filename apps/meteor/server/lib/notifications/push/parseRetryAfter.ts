const DEFAULT_RETRY_AFTER_MS = 60_000;
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

const IMF_FIXDATE = /^[A-Za-z]{3}, \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/;
const RFC_850_DATE = /^[A-Za-z]+, \d{2}-[A-Za-z]{3}-\d{2} \d{2}:\d{2}:\d{2} GMT$/;
const ASCTIME_DATE = /^[A-Za-z]{3} [A-Za-z]{3} {1,2}\d{1,2} \d{2}:\d{2}:\d{2} \d{4}$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function isValidCalendarDate(date: number, value: string): boolean {
	const parsed = new Date(date);

	let day: number;
	let month: number;
	let year: number;

	if (IMF_FIXDATE.test(value)) {
		const match = value.match(/^[A-Za-z]{3}, (\d{2}) ([A-Za-z]{3}) (\d{4})/);
		if (!match) return false;

		day = Number(match[1]);
		month = MONTHS.indexOf(match[2]);
		year = Number(match[3]);
	} else if (RFC_850_DATE.test(value)) {
		const match = value.match(/^[A-Za-z]+, (\d{2})-([A-Za-z]{3})-(\d{2})/);
		if (!match) return false;

		day = Number(match[1]);
		month = MONTHS.indexOf(match[2]);
		year = parsed.getUTCFullYear();
	} else if (ASCTIME_DATE.test(value)) {
		const match = value.match(/^[A-Za-z]{3} ([A-Za-z]{3}) {1,2}(\d{1,2}) \d{2}:\d{2}:\d{2} (\d{4})/);
		if (!match) return false;

		month = MONTHS.indexOf(match[1]);
		day = Number(match[2]);
		year = Number(match[3]);
	} else {
		return false;
	}

	return month !== -1 && parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month && parsed.getUTCDate() === day;
}

export function parseRetryAfterMs(header: string | null, now = Date.now()): number {
	const value = header?.trim();

	if (!value) {
		return DEFAULT_RETRY_AFTER_MS;
	}

	if (/^\d+$/.test(value)) {
		return Math.min(Number(value) * 1000, MAX_TIMEOUT_MS);
	}

	let date: number | undefined;

	if (IMF_FIXDATE.test(value)) {
		date = Date.parse(value);
	} else if (RFC_850_DATE.test(value)) {
		const match = value.match(/^[A-Za-z]+, \d{2}-[A-Za-z]{3}-(\d{2})/);

		if (match) {
			const currentYear = new Date(now).getUTCFullYear();
			let year = Math.floor(currentYear / 100) * 100 + Number(match[1]);

			// HTTP-date rule: dates more than 50 years in the future
			// must be interpreted as the most recent past year with the same suffix.
			if (year > currentYear + 50) {
				year -= 100;
			}

			const normalizedValue = value.replace(/-(\d{2}) (?=\d{2}:)/, `-${year} `);
			date = Date.parse(normalizedValue);
		}
	} else if (ASCTIME_DATE.test(value)) {
		date = Date.parse(`${value} GMT`);
	}

	if (date !== undefined && !Number.isNaN(date) && isValidCalendarDate(date, value)) {
		return Math.min(Math.max(0, date - now), MAX_TIMEOUT_MS);
	}

	return DEFAULT_RETRY_AFTER_MS;
}
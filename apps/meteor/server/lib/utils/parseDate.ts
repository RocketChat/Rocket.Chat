import { isValid, parseISO } from 'date-fns';

/** Reads an ISO 8601 string, taking a date without a time as local, or any other format that `Date` understands. */
export const parseDate = (value: string): Date => {
	const date = parseISO(value);
	return isValid(date) ? date : new Date(value);
};

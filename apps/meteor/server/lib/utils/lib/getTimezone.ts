import { guessTimezone, guessTimezoneFromOffset } from '@rocket.chat/tools';

import { settings } from '../../../settings';

const timezoneFromUserOffset = (offset?: string | number | null): string => {
	if (offset === undefined || offset === null || offset === '') {
		return guessTimezone();
	}

	return guessTimezoneFromOffset(offset);
};

export const getTimezone = (user?: { utcOffset?: string | number | null } | null): string => {
	const timezone = settings.get('Default_Timezone_For_Reporting');

	switch (timezone) {
		case 'custom':
			return settings.get<string>('Default_Custom_Timezone');
		case 'user':
			return timezoneFromUserOffset(user?.utcOffset);
		default:
			return guessTimezone();
	}
};

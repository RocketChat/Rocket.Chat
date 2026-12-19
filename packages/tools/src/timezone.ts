// Zones that Intl and Temporal still report under a legacy IANA name instead
// of the current canonical one (Temporal keeps whatever ID it is given).
// Source: https://data.iana.org/time-zones/tzdb/backward
// Ref: https://github.com/tc39/proposal-temporal/issues/3249
const LEGACY_TO_CANONICAL: Record<string, string> = {
	'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
	'America/Catamarca': 'America/Argentina/Catamarca',
	'America/Cordoba': 'America/Argentina/Cordoba',
	'America/Godthab': 'America/Nuuk',
	'America/Indianapolis': 'America/Indiana/Indianapolis',
	'America/Jujuy': 'America/Argentina/Jujuy',
	'America/Louisville': 'America/Kentucky/Louisville',
	'America/Mendoza': 'America/Argentina/Mendoza',
	'Asia/Calcutta': 'Asia/Kolkata',
	'Asia/Katmandu': 'Asia/Kathmandu',
	'Asia/Rangoon': 'Asia/Yangon',
	'Asia/Saigon': 'Asia/Ho_Chi_Minh',
	'Atlantic/Faeroe': 'Atlantic/Faroe',
	'Europe/Kiev': 'Europe/Kyiv',
	'Pacific/Enderbury': 'Pacific/Kanton',
};

export const canonicalizeTimezone = (name: string): string => {
	try {
		const resolved = new Intl.DateTimeFormat(undefined, { timeZone: name }).resolvedOptions().timeZone;
		return LEGACY_TO_CANONICAL[resolved] ?? resolved;
	} catch {
		return name;
	}
};

export const getTimezoneNames = (): string[] => {
	const intl = Intl as typeof Intl & { supportedValuesOf?(key: 'timeZone'): string[] };
	const zones = typeof intl.supportedValuesOf === 'function' ? intl.supportedValuesOf('timeZone') : [];
	return zones.map((name) => LEGACY_TO_CANONICAL[name] ?? name).sort();
};

export const guessTimezone = (): string => {
	const resolved = Temporal.Now.timeZoneId();
	return LEGACY_TO_CANONICAL[resolved] ?? resolved;
};

export const guessTimezoneFromOffset = (offset: string | number): string => {
	const hours = Number(offset);
	// No time zone has this offset
	if (!Number.isFinite(hours) || hours < -12 || hours > 14) {
		return guessTimezone();
	}

	const offsetNanoseconds = Math.round(hours * 60) * 60 * 1e9;
	const now = Temporal.Now.instant();

	for (const tz of Intl.supportedValuesOf('timeZone')) {
		// Skip synthetic Etc/ zones — prefer geographic names (DST-aware)
		if (tz.startsWith('Etc/')) {
			continue;
		}
		if (now.toZonedDateTimeISO(tz).offsetNanoseconds === offsetNanoseconds) {
			return LEGACY_TO_CANONICAL[tz] ?? tz;
		}
	}

	// Fallback to Etc/GMT when no geographic zone matches
	const intHours = Math.trunc(hours);
	if (intHours === 0) {
		return 'Etc/GMT';
	}
	return `Etc/GMT${intHours > 0 ? '-' : '+'}${Math.abs(intHours)}`;
};

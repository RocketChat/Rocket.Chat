export type SettingMatcher = {
	has(id: string): boolean;
};

const WILDCARD = '*';
const EXCLUSION = '!';

type Patterns = {
	ids: Set<string>;
	prefixes: string[];
};

const addPattern = ({ ids, prefixes }: Patterns, pattern: string): void => {
	if (pattern.endsWith(WILDCARD)) {
		prefixes.push(pattern.slice(0, -WILDCARD.length));
		return;
	}

	ids.add(pattern);
};

const matchesAny = ({ ids, prefixes }: Patterns, id: string): boolean => ids.has(id) || prefixes.some((prefix) => id.startsWith(prefix));

/**
 * Parses a comma-separated list of setting or group IDs, as `SETTINGS_BLOCKED`, `SETTINGS_HIDDEN` and
 * `SETTINGS_REQUIRED_ON_WIZARD` take it. An entry is an exact ID, or a prefix followed by `*` (`*` alone
 * matches everything); an entry starting with `!` excludes what it matches, whatever the other entries say.
 */
export const createSettingMatcher = (list = ''): SettingMatcher => {
	const included: Patterns = { ids: new Set(), prefixes: [] };
	const excluded: Patterns = { ids: new Set(), prefixes: [] };

	for (const entry of list.split(',')) {
		const trimmed = entry.trim();
		const isExclusion = trimmed.startsWith(EXCLUSION);
		const pattern = isExclusion ? trimmed.slice(EXCLUSION.length).trim() : trimmed;

		if (pattern) {
			addPattern(isExclusion ? excluded : included, pattern);
		}
	}

	return {
		has: (id) => matchesAny(included, id) && !matchesAny(excluded, id),
	};
};

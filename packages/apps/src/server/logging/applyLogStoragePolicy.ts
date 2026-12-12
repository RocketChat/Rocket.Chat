import { LogMessageSeverity } from '@rocket.chat/apps-engine/definition/accessors';
import type { AppLogStoragePolicy } from '@rocket.chat/core-typings';

import type { ILoggerStorageEntry } from './ILoggerStorageEntry';

const policies: Record<AppLogStoragePolicy, (entry: ILoggerStorageEntry) => ILoggerStorageEntry | null> = {
	all: (entry) => entry,
	errors: (entry) => {
		const entries = entry.entries.filter(({ severity }) => severity === LogMessageSeverity.ERROR);

		return entries.length ? { ...entry, entries } : null;
	},
	none: () => null,
};

/**
 * Returns the part of `entry` an app's log storage policy allows to be stored, or `null` when nothing is.
 */
export function applyLogStoragePolicy(entry: ILoggerStorageEntry, policy: AppLogStoragePolicy = 'all'): ILoggerStorageEntry | null {
	return policies[policy](entry);
}

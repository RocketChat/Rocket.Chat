import type { Db, ReadPreferenceLike } from 'mongodb';
import { ReadPreference } from 'mongodb';

export function readSecondaryPreferred(db?: Db, tags: any[] = []): ReadPreferenceLike {
	if (tags.length) {
		return new ReadPreference(ReadPreference.SECONDARY_PREFERRED, tags);
	}

	const connectionTags = db?.readPreference?.tags;
	if (connectionTags?.length) {
		return new ReadPreference(ReadPreference.SECONDARY_PREFERRED, connectionTags);
	}

	// For some reason the new ReadPreference definition requires the tags parameter even not been
	// required by the code implementation and, for some reason, when passing an empty array it
	// doesn't ignore the tags and stop using the secondaries.
	return ReadPreference.SECONDARY_PREFERRED;
}

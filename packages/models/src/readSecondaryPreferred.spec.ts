import type { Db } from 'mongodb';
import { ReadPreference } from 'mongodb';

import { readSecondaryPreferred } from './readSecondaryPreferred';

describe('readSecondaryPreferred', () => {
	it('keeps the connection read-preference tags when the db comes from another copy of the driver', () => {
		const tags = [{ dc: 'ny' }];
		const db = { readPreference: { mode: 'secondaryPreferred', tags } } as unknown as Db;

		const result = readSecondaryPreferred(db);

		expect(result).toBeInstanceOf(ReadPreference);
		expect(result).toMatchObject({ mode: ReadPreference.SECONDARY_PREFERRED, tags });
	});

	it('falls back to plain secondaryPreferred when the connection has no tags', () => {
		expect(readSecondaryPreferred({ readPreference: { mode: 'primary' } } as unknown as Db)).toBe(ReadPreference.SECONDARY_PREFERRED);
		expect(readSecondaryPreferred()).toBe(ReadPreference.SECONDARY_PREFERRED);
	});
});

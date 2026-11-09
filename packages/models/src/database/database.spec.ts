import type { Db, MongoClient } from 'mongodb';
import { ReadPreference } from 'mongodb';

import { readSecondaryPreferred, setDatabase } from './database.js';

describe('readSecondaryPreferred', () => {
	it('keeps the connection read-preference tags when the db comes from another copy of the driver', () => {
		const tags = [{ dc: 'ny' }];
		setDatabase({ db: { readPreference: { mode: 'secondaryPreferred', tags } } as unknown as Db, client: {} as MongoClient });

		const result = readSecondaryPreferred();

		expect(result).toBeInstanceOf(ReadPreference);
		expect(result).toMatchObject({ mode: ReadPreference.SECONDARY_PREFERRED, tags });
	});

	it('falls back to plain secondaryPreferred when the connection has no tags', () => {
		setDatabase({ db: { readPreference: { mode: 'primary' } } as unknown as Db, client: {} as MongoClient });

		expect(readSecondaryPreferred()).toMatchObject({ mode: ReadPreference.SECONDARY_PREFERRED, tags: undefined });
	});
});

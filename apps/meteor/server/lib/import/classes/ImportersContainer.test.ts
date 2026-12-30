import { describe, it } from 'node:test';

import { expect } from 'chai';

import type { ImporterInfo } from '../definitions/ImporterInfo';
import { ImportersContainer } from './ImportersContainer';

describe('ImportersContainer', () => {
	it('should list the importers that are not hidden, in the order they were added', () => {
		const importers = new ImportersContainer();
		const importer = class {} as unknown as ImporterInfo['importer'];
		importers.add({ key: 'csv', name: 'CSV', importer });
		importers.add({ key: 'hidden', name: 'Hidden', importer, visible: false });
		importers.add({ key: 'slack', name: 'Slack', importer, visible: true });

		expect(importers.getAllVisible().map(({ key }) => key)).to.deep.equal(['csv', 'slack']);
	});
});

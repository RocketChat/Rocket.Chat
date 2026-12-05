import { before, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const getMessageReader = sinon.stub();
let isMessageReadableBy: any;

before(async () => {
	mock.module('../../hooks/messages/messageReader', { exports: { getMessageReader } });
	({ isMessageReadableBy } = await import('./isMessageReadableBy'));
});

describe('isMessageReadableBy', () => {
	const requirement = { policyId: '1', classification: 2, required: ['k'], anyOf: [] };
	const labelled = { securityLabel: { policyId: '1', classification: 2, categories: [] }, securityAccess: requirement };

	it('lets anyone read an unlabelled message', async () => {
		getMessageReader.resolves([]);
		expect(await isMessageReadableBy('u1', {})).to.equal(true);
	});

	it('lets a cleared user read a labelled message and keeps it from others', async () => {
		getMessageReader.withArgs('cleared').resolves([{ policyId: '1', classifications: [2], keys: ['k'] }]);
		getMessageReader.withArgs('uncleared').resolves([]);

		expect(await isMessageReadableBy('cleared', labelled)).to.equal(true);
		expect(await isMessageReadableBy('uncleared', labelled)).to.equal(false);
	});
});

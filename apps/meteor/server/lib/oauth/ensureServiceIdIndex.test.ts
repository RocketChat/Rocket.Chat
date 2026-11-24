import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const createServiceIdIndex = sinon.stub();
const error = sinon.stub();

let ensureServiceIdIndex: any;

describe('ensureServiceIdIndex', () => {
	before(async () => {
		mockModel('Users', { createServiceIdIndex });
		mock.module('./logger', { exports: { logger: { error } } });
		({ ensureServiceIdIndex } = await import('./ensureServiceIdIndex'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		createServiceIdIndex.reset();
		error.resetHistory();
	});

	it('should create the index once per service', async () => {
		createServiceIdIndex.resolves('services.github.id_1');

		await ensureServiceIdIndex('github');
		await ensureServiceIdIndex('github');
		await ensureServiceIdIndex('gitlab');

		expect(createServiceIdIndex.args).to.deep.equal([['github'], ['gitlab']]);
	});

	it('should log a failure without throwing and try again the next time the service is configured', async () => {
		createServiceIdIndex.onFirstCall().rejects(new Error('E11000 duplicate key error'));
		createServiceIdIndex.onSecondCall().resolves('services.google.id_1');

		await ensureServiceIdIndex('google');
		await ensureServiceIdIndex('google');

		expect(error.calledOnce).to.be.true;
		expect(createServiceIdIndex.calledTwice).to.be.true;
	});
});

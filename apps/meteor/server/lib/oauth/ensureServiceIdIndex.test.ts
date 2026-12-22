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

	it('should create the index every time the service is configured, so a service added again after its removal gets it back', async () => {
		createServiceIdIndex.resolves('services.github.id_1');

		await ensureServiceIdIndex('github');
		await ensureServiceIdIndex('github');

		expect(createServiceIdIndex.args).to.deep.equal([['github'], ['github']]);
	});

	it('should log a failure without throwing', async () => {
		createServiceIdIndex.rejects(new Error('E11000 duplicate key error'));

		await ensureServiceIdIndex('google');

		expect(error.calledOnce).to.be.true;
	});
});

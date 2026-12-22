import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import { MongoServerError } from 'mongodb';
import sinon from 'sinon';

const dropServiceIdIndex = sinon.stub();
const error = sinon.stub();

let removeServiceIdIndex: typeof import('./removeServiceIdIndex').removeServiceIdIndex;

describe('removeServiceIdIndex', () => {
	before(async () => {
		mockModel('Users', { dropServiceIdIndex });
		mock.module('./logger', { exports: { logger: { error } } });
		({ removeServiceIdIndex } = await import('./removeServiceIdIndex'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		dropServiceIdIndex.reset();
		error.resetHistory();
	});

	it('should drop the index of the service', async () => {
		dropServiceIdIndex.resolves({ ok: 1 });

		await removeServiceIdIndex('acme');

		expect(dropServiceIdIndex.calledOnceWithExactly('acme')).to.be.true;
		expect(error.called).to.be.false;
	});

	it('should ignore a service that never had an index', async () => {
		dropServiceIdIndex.rejects(new MongoServerError({ message: 'index not found', code: 27, codeName: 'IndexNotFound' }));

		await removeServiceIdIndex('acme');

		expect(error.called).to.be.false;
	});

	it('should log any other failure without throwing', async () => {
		dropServiceIdIndex.rejects(new Error('not primary'));

		await removeServiceIdIndex('acme');

		expect(error.calledOnce).to.be.true;
	});
});

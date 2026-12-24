import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeMessage } from '../../../../tests/mocks/data';

describe('Matrix search indexing', () => {
	const on = sinon.stub().returns(true);
	const add = sinon.stub();
	before(async () => {
		mock.module('../../../settings', { exports: { settings: { watch: (_key: string, cb: () => void) => cb() } } });
		mock.module('../../callbacks', { exports: { callbacks: { priority: { MEDIUM: 1 }, add } } });
		mock.module('../service', { exports: { searchProviderService: { activeProvider: { on } } } });
		mock.module('../logger/logger', { exports: { SearchLogger: { debug: sinon.stub() } } });
		// Register callbacks against the isolated provider.
		await import('.');
	});
	after(() => mock.restoreAll());

	it('skips Matrix index updates, preserves the message for internal callbacks and still removes stale entries', () => {
		const matrix = createFakeMessage({
			t: 'e2e',
			msg: '',
			content: { algorithm: 'm.megolm.v1.aes-sha2', session_id: 's', ciphertext: 'private' },
		});
		const native = createFakeMessage({ t: 'e2e', msg: '', content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'native' } });
		const save = add.getCalls().find(({ args }) => args[0] === 'afterSaveMessage')?.args[1];
		const remove = add.getCalls().find(({ args }) => args[0] === 'afterDeleteMessage')?.args[1];
		expect(save(matrix)).to.equal(matrix);
		save(native);
		remove(matrix);
		expect(on.args).to.deep.equal([
			['message.save', native._id],
			['message.delete', matrix._id],
		]);
	});
});

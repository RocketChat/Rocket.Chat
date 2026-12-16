import * as assert from 'node:assert';
import { describe, it } from 'node:test';

import { createHostClient } from '../../host';
import { Persistence } from '../Persistence';
import { createRecordingSender } from './helpers/parityHarness';

const setup = () => {
	const rec = createRecordingSender();
	return { rec, senderFn: rec.sender };
};

describe('Persistence (base-runtime)', () => {
	it('create sends persistence.create with the data', async () => {
		const { rec, senderFn } = setup();
		await new Persistence(createHostClient(senderFn)).create({ a: 1 });
		assert.deepStrictEqual(rec.emitted()[0], { method: 'persistence.create', params: { data: { a: 1 } } });
	});

	it('createWithAssociation wraps the single association into an array (persistence.createWithAssociations)', async () => {
		const { rec, senderFn } = setup();
		const assoc = { type: 1, id: 'x' } as any;
		await new Persistence(createHostClient(senderFn)).createWithAssociation({ a: 1 }, assoc);
		assert.deepStrictEqual(rec.emitted()[0], {
			method: 'persistence.createWithAssociations',
			params: { data: { a: 1 }, associations: [assoc] },
		});
	});

	it('update defaults upsert to false', async () => {
		const { rec, senderFn } = setup();
		await new Persistence(createHostClient(senderFn)).update('id1', { a: 1 });
		assert.deepStrictEqual(rec.emitted()[0], {
			method: 'persistence.update',
			params: { id: 'id1', data: { a: 1 }, upsert: false },
		});
	});

	it('updateByAssociation wraps the association and defaults upsert to false', async () => {
		const { rec, senderFn } = setup();
		const assoc = { type: 1, id: 'x' } as any;
		await new Persistence(createHostClient(senderFn)).updateByAssociation(assoc, { a: 1 });
		assert.deepStrictEqual(rec.emitted()[0], {
			method: 'persistence.updateByAssociations',
			params: { associations: [assoc], data: { a: 1 }, upsert: false },
		});
	});

	it('removeByAssociation wraps the single association into an array', async () => {
		const { rec, senderFn } = setup();
		const assoc = { type: 1, id: 'x' } as any;
		await new Persistence(createHostClient(senderFn)).removeByAssociation(assoc);
		assert.deepStrictEqual(rec.emitted()[0], {
			method: 'persistence.removeByAssociations',
			params: { associations: [assoc] },
		});
	});

	it('createWithAssociations forwards the associations array as-is', async () => {
		const { rec, senderFn } = setup();
		const assocs = [{ type: 1, id: 'x' } as any, { type: 2, id: 'y' } as any];
		await new Persistence(createHostClient(senderFn)).createWithAssociations({ a: 1 }, assocs);
		assert.deepStrictEqual(rec.emitted()[0], {
			method: 'persistence.createWithAssociations',
			params: { data: { a: 1 }, associations: assocs },
		});
	});

	it('updateByAssociations forwards the associations array and defaults upsert to false', async () => {
		const { rec, senderFn } = setup();
		const assocs = [{ type: 1, id: 'x' } as any, { type: 2, id: 'y' } as any];
		await new Persistence(createHostClient(senderFn)).updateByAssociations(assocs, { a: 1 });
		assert.deepStrictEqual(rec.emitted()[0], {
			method: 'persistence.updateByAssociations',
			params: { associations: assocs, data: { a: 1 }, upsert: false },
		});
	});

	it('remove sends persistence.remove with the id', async () => {
		const { rec, senderFn } = setup();
		await new Persistence(createHostClient(senderFn)).remove('id1');
		assert.deepStrictEqual(rec.emitted()[0], { method: 'persistence.remove', params: { id: 'id1' } });
	});

	it('removeByAssociations forwards the associations array as-is', async () => {
		const { rec, senderFn } = setup();
		const assocs = [{ type: 1, id: 'x' } as any, { type: 2, id: 'y' } as any];
		await new Persistence(createHostClient(senderFn)).removeByAssociations(assocs);
		assert.deepStrictEqual(rec.emitted()[0], {
			method: 'persistence.removeByAssociations',
			params: { associations: assocs },
		});
	});
});

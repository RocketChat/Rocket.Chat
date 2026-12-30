import { orderSrvRecords } from './dnsResolver';

describe('orderSrvRecords', () => {
	it('orders by ascending priority', () => {
		const ordered = orderSrvRecords(
			[
				{ priority: 20, weight: 0, name: 'backup.tld', port: 5269 },
				{ priority: 10, weight: 0, name: 'primary.tld', port: 5269 },
			],
			() => 0,
		);

		expect(ordered.map((r) => r.name)).toEqual(['primary.tld', 'backup.tld']);
	});

	it('R8: groups the records of a priority wherever they are in the answer, and leaves the answer as it was', () => {
		const records = [
			{ priority: 20, weight: 0, name: 'backup-1.tld', port: 5269 },
			{ priority: 10, weight: 0, name: 'primary-1.tld', port: 5269 },
			{ priority: 20, weight: 0, name: 'backup-2.tld', port: 5269 },
			{ priority: 10, weight: 0, name: 'primary-2.tld', port: 5269 },
		];
		const answer = [...records];

		expect(orderSrvRecords(records, () => 0).map((r) => r.name)).toEqual([
			'primary-1.tld',
			'primary-2.tld',
			'backup-1.tld',
			'backup-2.tld',
		]);
		expect(records).toEqual(answer);
	});

	it('keeps zero-weight records selectable within a priority group', () => {
		const ordered = orderSrvRecords(
			[
				{ priority: 10, weight: 0, name: 'a.tld', port: 5269 },
				{ priority: 10, weight: 0, name: 'b.tld', port: 5269 },
			],
			() => 0.99,
		);

		expect(ordered).toHaveLength(2);
		expect(new Set(ordered.map((r) => r.name))).toEqual(new Set(['a.tld', 'b.tld']));
	});

	it('prefers heavier records when random is low', () => {
		const ordered = orderSrvRecords(
			[
				{ priority: 10, weight: 1, name: 'light.tld', port: 5269 },
				{ priority: 10, weight: 1000, name: 'heavy.tld', port: 5269 },
			],
			() => 0.5,
		);

		expect(ordered[0].name).toBe('heavy.tld');
	});
});

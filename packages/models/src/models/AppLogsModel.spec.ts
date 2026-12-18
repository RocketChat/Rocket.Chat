jest.mock('./BaseRaw', () => ({
	BaseRaw: class {
		constructor(
			public db: unknown,
			public name?: string,
		) {}
	},
}));

// oxlint-disable-next-line import-x/first -- must be registered before the module under test is loaded
import { AppsLogsModel } from './AppLogsModel';

describe('AppsLogsModel.getDistinctFieldsForFilters', () => {
	it('returns empty arrays when the aggregation yields no documents', async () => {
		const toArray = jest.fn().mockResolvedValue([]);
		const aggregate = jest.fn().mockReturnValue({ toArray });
		const model = new AppsLogsModel({ collection: () => ({}) } as never);
		Object.defineProperty(model, 'aggregate', { value: aggregate });

		const result = await model.getDistinctFieldsForFilters('app-without-logs');

		expect(aggregate).toHaveBeenCalledWith([
			{ $match: { appId: 'app-without-logs' } },
			{ $group: { _id: null, instanceIds: { $addToSet: '$instanceId' }, methods: { $addToSet: '$method' } } },
		]);
		expect(result).toEqual({ instanceIds: [], methods: [] });
	});

	it('returns distinct instanceIds and methods when logs exist', async () => {
		const toArray = jest.fn().mockResolvedValue([{ instanceIds: ['inst-1'], methods: ['execute'] }]);
		const aggregate = jest.fn().mockReturnValue({ toArray });
		const model = new AppsLogsModel({ collection: () => ({}) } as never);
		Object.defineProperty(model, 'aggregate', { value: aggregate });

		const result = await model.getDistinctFieldsForFilters('app-with-logs');

		expect(result).toEqual({ instanceIds: ['inst-1'], methods: ['execute'] });
	});
});
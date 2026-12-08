import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import { fn } from 'jest-mock';

import { requireFresh } from '../../tests/mocks/utils/requireFresh';

const AirGappedRestriction = { computeRestriction: fn() };

const statisticsModel = {
	findLastStatsToken: fn<() => Promise<string | undefined>>(),
};

let sendUsageReportAndComputeRestriction: typeof import('./usageReport').sendUsageReportAndComputeRestriction;

describe('sendUsageReportAndComputeRestriction', () => {
	before(() => {
		mock.module('@rocket.chat/license', {
			exports: {
				AirGappedRestriction,
			},
		});
		mock.module('../lib/statistics/functions/sendUsageReport', {
			exports: {
				sendUsageReport: () => undefined,
			},
		});
		sendUsageReportAndComputeRestriction = requireFresh<typeof import('./usageReport')>(
			require,
			'./usageReport',
		).sendUsageReportAndComputeRestriction;
	});
	after(() => mock.restoreAll());

	before(() => {
		mockModel('Statistics', statisticsModel);
	});

	beforeEach(() => {
		statisticsModel.findLastStatsToken.mockClear();
		AirGappedRestriction.computeRestriction.mockClear();
	});

	it('should pass statsToken to computeRestriction when provided', async () => {
		const mockStatsToken = 'test-token';
		await sendUsageReportAndComputeRestriction(mockStatsToken);

		expect(AirGappedRestriction.computeRestriction).toHaveBeenCalledWith(mockStatsToken);
		expect(statisticsModel.findLastStatsToken).not.toHaveBeenCalled();
	});

	it('should use findLastStatsToken result when statsToken is omitted', async () => {
		const mockLastToken = 'last-token';
		statisticsModel.findLastStatsToken.mockResolvedValue(mockLastToken);

		await sendUsageReportAndComputeRestriction();

		expect(statisticsModel.findLastStatsToken).toHaveBeenCalled();
		expect(AirGappedRestriction.computeRestriction).toHaveBeenCalledWith(mockLastToken);
	});

	it('should pass undefined to computeRestriction when both statsToken is omitted and findLastStatsToken returns undefined', async () => {
		statisticsModel.findLastStatsToken.mockResolvedValue(undefined);

		await sendUsageReportAndComputeRestriction();

		expect(statisticsModel.findLastStatsToken).toHaveBeenCalled();
		expect(AirGappedRestriction.computeRestriction).toHaveBeenCalledWith(undefined);
	});
});

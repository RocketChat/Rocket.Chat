import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../tests/mocks/utils/requireFresh';

const AirGappedRestriction = { computeRestriction: sinon.stub() };

const statisticsModel = {
	findLastStatsToken: sinon.stub<[], Promise<string | undefined>>(),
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
		statisticsModel.findLastStatsToken.resetHistory();
		AirGappedRestriction.computeRestriction.resetHistory();
	});

	it('should pass statsToken to computeRestriction when provided', async () => {
		const mockStatsToken = 'test-token';
		await sendUsageReportAndComputeRestriction(mockStatsToken);

		sinon.assert.calledWithExactly(AirGappedRestriction.computeRestriction, mockStatsToken);
		expect(statisticsModel.findLastStatsToken.called).to.be.false;
	});

	it('should use findLastStatsToken result when statsToken is omitted', async () => {
		const mockLastToken = 'last-token';
		statisticsModel.findLastStatsToken.resolves(mockLastToken);

		await sendUsageReportAndComputeRestriction();

		expect(statisticsModel.findLastStatsToken.called).to.be.true;
		sinon.assert.calledWithExactly(AirGappedRestriction.computeRestriction, mockLastToken);
	});

	it('should pass undefined to computeRestriction when both statsToken is omitted and findLastStatsToken returns undefined', async () => {
		statisticsModel.findLastStatsToken.resolves(undefined);

		await sendUsageReportAndComputeRestriction();

		expect(statisticsModel.findLastStatsToken.called).to.be.true;
		sinon.assert.calledWithExactly(AirGappedRestriction.computeRestriction, undefined);
	});
});

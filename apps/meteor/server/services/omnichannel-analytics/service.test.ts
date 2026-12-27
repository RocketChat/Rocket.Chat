import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import type * as Service from './service';

const getTimezone = sinon.stub();

describe('OmnichannelAnalyticsService', () => {
	let service: Service.OmnichannelAnalyticsService;
	let conversations: Date[];

	before(async () => {
		mock.module('../../lib/callbacks', { exports: { callbacks: { run: async (_hook: string, query: unknown) => query } } });
		mock.module('../../lib/i18n', { exports: { i18n: { getFixedT: () => (key: string) => key } } });
		mock.module('../../lib/utils/lib/getTimezone', { exports: { getTimezone } });
		mockModel('LivechatRooms', {
			getTotalConversationsBetweenDate: async (_type: string, { gte, lte }: { gte: Date; lte: Date }) =>
				conversations.filter((ts) => ts >= gte && ts <= lte).length,
		});

		const { OmnichannelAnalyticsService } = await import('./service');
		service = new OmnichannelAnalyticsService();
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		conversations = [];
		getTimezone.reset();
	});

	const getChart = async (timezone: string, from: string, to: string) => {
		getTimezone.returns(timezone);
		const chart = await service.getAnalyticsChartData({
			daterange: { from, to },
			chartOptions: { name: 'Total_conversations' },
			executedBy: 'manager',
		});
		if (!chart) {
			throw new Error('expected chart data');
		}
		return chart;
	};

	const everyMinutes = (minutes: number, from: string, to: string) => {
		const dates: Date[] = [];
		for (let ts = Date.parse(from); ts < Date.parse(to); ts += minutes * 60 * 1000) {
			dates.push(new Date(ts));
		}
		return dates;
	};

	const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

	describe('getAnalyticsChartData for a single day', () => {
		[
			['UTC', '2026-12-26T00:00:00Z', '2026-12-27T00:00:00Z'],
			['America/Sao_Paulo', '2026-12-26T03:00:00Z', '2026-12-27T03:00:00Z'],
			['Asia/Kolkata', '2026-12-25T18:30:00Z', '2026-12-26T18:30:00Z'],
			['Asia/Kathmandu', '2026-12-25T18:15:00Z', '2026-12-26T18:15:00Z'],
		].forEach(([timezone, start, end]) => {
			it(`counts every conversation of the day once in ${timezone}`, async () => {
				conversations = everyMinutes(15, start, end);

				const { dataPoints } = await getChart(timezone, '2026-12-26', '2026-12-26');

				expect(dataPoints).to.deep.equal(Array(24).fill(4));
			});
		});

		it('labels each hour with its start and end in the reporting time zone', async () => {
			const { dataLabels } = await getChart('Asia/Kolkata', '2026-12-26', '2026-12-26');

			expect(dataLabels).to.have.lengthOf(24);
			expect(dataLabels[0]).to.equal('12AM-1AM');
			expect(dataLabels[9]).to.equal('9AM-10AM');
			expect(dataLabels[23]).to.equal('11PM-12AM');
		});

		it('puts a conversation under the hour it started', async () => {
			conversations = [new Date('2026-12-26T04:10:00Z')]; // 9:40 AM in India

			const { dataLabels, dataPoints } = await getChart('Asia/Kolkata', '2026-12-26', '2026-12-26');

			expect(dataLabels[dataPoints.indexOf(1)]).to.equal('9AM-10AM');
		});

		it('covers the 25 hours of the day the clocks go back', async () => {
			conversations = everyMinutes(15, '2026-11-01T04:00:00Z', '2026-11-02T05:00:00Z');

			const { dataPoints } = await getChart('America/New_York', '2026-11-01', '2026-11-01');

			expect(dataPoints).to.deep.equal(Array(25).fill(4));
		});

		it('covers only the 23 hours of the day the clocks go forward', async () => {
			conversations = everyMinutes(15, '2026-03-08T00:00:00Z', '2026-03-10T00:00:00Z');

			const { dataPoints } = await getChart('America/New_York', '2026-03-08', '2026-03-08');

			expect(dataPoints).to.deep.equal(Array(23).fill(4));
		});
	});

	describe('getAnalyticsChartData when the clocks change at unusual times', () => {
		it('counts the hour that repeats just before midnight', async () => {
			conversations = everyMinutes(15, '2026-04-04T03:00:00Z', '2026-04-05T04:00:00Z');

			const { dataPoints } = await getChart('America/Santiago', '2026-04-04', '2026-04-04');

			expect(dataPoints).to.deep.equal(Array(25).fill(4));
		});

		it('keeps every conversation when the clocks move by half an hour', async () => {
			conversations = everyMinutes(15, '2026-04-04T13:00:00Z', '2026-04-05T13:30:00Z');

			const { dataPoints } = await getChart('Australia/Lord_Howe', '2026-04-05', '2026-04-05');

			expect(sum(dataPoints)).to.equal(98);
		});

		it('counts no conversation twice when an offset has 45 minutes', async () => {
			conversations = everyMinutes(15, '2026-04-04T10:15:00Z', '2026-04-05T11:15:00Z');

			const { dataPoints } = await getChart('Pacific/Chatham', '2026-04-05', '2026-04-05');

			expect(dataPoints).to.deep.equal(Array(25).fill(4));
		});

		it('starts the day at the first midnight when midnight happens twice', async () => {
			conversations = everyMinutes(15, '2026-11-01T04:00:00Z', '2026-11-02T05:00:00Z');

			const { dataPoints } = await getChart('America/Havana', '2026-11-01', '2026-11-01');

			expect(dataPoints).to.deep.equal(Array(25).fill(4));
		});

		it('returns each day once when one of them has no midnight', async () => {
			conversations = everyMinutes(60, '2026-03-07T05:00:00Z', '2026-03-10T04:00:00Z');

			const { dataLabels, dataPoints } = await getChart('America/Havana', '2026-03-07', '2026-03-09');

			expect(dataLabels).to.deep.equal(['3/7', '3/8', '3/9']);
			expect(dataPoints).to.deep.equal([24, 23, 24]);
		});
	});

	describe('getAnalyticsChartData for several days', () => {
		[
			['UTC', '2026-12-24T00:00:00Z', '2026-12-27T00:00:00Z'],
			['America/Sao_Paulo', '2026-12-24T03:00:00Z', '2026-12-27T03:00:00Z'],
			['Asia/Kolkata', '2026-12-23T18:30:00Z', '2026-12-26T18:30:00Z'],
		].forEach(([timezone, start, end]) => {
			it(`returns one point per selected day in ${timezone}`, async () => {
				conversations = everyMinutes(60, start, end);

				const { dataLabels, dataPoints } = await getChart(timezone, '2026-12-24', '2026-12-26');

				expect(dataLabels).to.deep.equal(['12/24', '12/25', '12/26']);
				expect(dataPoints).to.deep.equal([24, 24, 24]);
			});
		});

		it('leaves out conversations from outside the selected days', async () => {
			conversations = everyMinutes(60, '2026-12-20T00:00:00Z', '2026-12-31T00:00:00Z');

			const { dataPoints } = await getChart('America/Sao_Paulo', '2026-12-24', '2026-12-26');

			expect(sum(dataPoints)).to.equal(72);
		});

		it('keeps the days aligned when the clocks change in between', async () => {
			conversations = everyMinutes(60, '2026-10-31T04:00:00Z', '2026-11-03T05:00:00Z');

			const { dataLabels, dataPoints } = await getChart('America/New_York', '2026-10-31', '2026-11-02');

			expect(dataLabels).to.deep.equal(['10/31', '11/1', '11/2']);
			expect(dataPoints).to.deep.equal([24, 25, 24]);
		});
	});
});

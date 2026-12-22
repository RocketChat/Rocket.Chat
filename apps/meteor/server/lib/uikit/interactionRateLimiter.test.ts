import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import type { RequestHandler } from 'express';
import sinon from 'sinon';

const settingValues: Record<string, unknown> = {
	API_Enable_Rate_Limiter: true,
	API_Enable_Rate_Limiter_Limit_Time_Default: 60000,
	API_Enable_Rate_Limiter_Limit_Calls_Default: 1,
};

let uiKitInteractionRateLimiter: RequestHandler;

const request = async (userId: string, visitorId?: string) => {
	const next = sinon.stub();
	const res = { setHeader: sinon.stub(), status: sinon.stub(), send: sinon.stub(), headersSent: false };
	res.status.returns(res);
	uiKitInteractionRateLimiter(
		{
			user: userId ? { _id: userId } : undefined,
			body: { visitor: visitorId ? { id: visitorId } : undefined },
			ip: '127.0.0.1',
			app: { get: () => undefined },
			headers: {},
		} as never,
		res as never,
		next,
	);
	await new Promise((resolve) => setImmediate(resolve));
	return { next, res };
};

describe('uiKitInteractionRateLimiter', () => {
	before(async () => {
		mock.module('../../settings', { exports: { settings: { get: (key: string) => settingValues[key] } } });
		({ uiKitInteractionRateLimiter } = await import('./interactionRateLimiter'));
	});

	after(() => mock.restoreAll());

	it('should answer 429 once a user is over the limit', async () => {
		for (let i = 0; i < 60; i++) {
			expect((await request('user-a')).next.calledOnce).to.be.true;
		}

		const { next, res } = await request('user-a');

		expect(next.called).to.be.false;
		expect(res.status.calledWith(429)).to.be.true;
	});

	it('should count each user on their own, even behind the same address', async () => {
		expect((await request('user-b')).next.calledOnce).to.be.true;
	});
});

describe('uiKitInteractionRateLimiter for visitors', () => {
	it('should count each visitor on their own, even behind the same address', async () => {
		for (let i = 0; i < 60; i++) {
			await request('', 'visitor-a');
		}

		expect((await request('', 'visitor-a')).res.status.calledWith(429)).to.be.true;
		expect((await request('', 'visitor-b')).next.calledOnce).to.be.true;
	});
});

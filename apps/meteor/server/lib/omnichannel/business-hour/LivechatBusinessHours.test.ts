import { after, before, describe, it, mock } from 'node:test';

import type { ILivechatBusinessHour } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createDefaultBusinessHourRow } from './LivechatBusinessHours';
import { getUtcOffset } from './weekDayTime';

let BusinessHourManager: typeof import('./BusinessHourManager').BusinessHourManager;
let DefaultBusinessHour: typeof import('./Default').DefaultBusinessHour;

const updateOneStub = sinon.stub().resolves();

describe('[OC] BusinessHour default timezone offset', () => {
	before(async () => {
		mock.module('../../../settings', { exports: {} });
		mock.module('../../callbacks', { exports: {} });
		mock.module('../../notifyListener', { exports: { notifyOnUserChange: sinon.stub() } });
		mock.module('../logger', { exports: { businessHourLogger: { error: sinon.stub() } } });
		mockModel('LivechatBusinessHours', { updateOne: updateOneStub });
		mockModel('Users', {});
		({ BusinessHourManager } = await import('./BusinessHourManager'));
		({ DefaultBusinessHour } = await import('./Default'));
	});

	after(() => mock.restoreAll());

	it('creates a default business hour row whose utc offset matches hasDaylightSavingTimeChanged', () => {
		const manager = new BusinessHourManager({} as any);
		const row = createDefaultBusinessHourRow();

		expect(row.timezone.utc).to.equal(getUtcOffset(row.timezone.name));
		expect(manager.hasDaylightSavingTimeChanged(row.timezone)).to.be.false;
	});

	it('saves a default business hour without timezoneName using a ±HH:MM utc offset', async () => {
		const manager = new BusinessHourManager({} as any);
		const defaultBusinessHour = new DefaultBusinessHour();
		const row = createDefaultBusinessHourRow() as ILivechatBusinessHour;

		const saved = await defaultBusinessHour.saveBusinessHour({ ...row, workHours: [] });

		expect(saved.timezone.utc).to.equal(getUtcOffset(saved.timezone.name));
		expect(manager.hasDaylightSavingTimeChanged(saved.timezone)).to.be.false;
	});

	it('saves a default business hour with an explicit timezoneName using its ±HH:MM utc offset', async () => {
		const defaultBusinessHour = new DefaultBusinessHour();
		const row = createDefaultBusinessHourRow() as ILivechatBusinessHour;

		const saved = await defaultBusinessHour.saveBusinessHour({
			...row,
			workHours: [],
			timezoneName: 'Asia/Kolkata',
		});

		expect(saved.timezone).to.deep.equal({
			name: 'Asia/Kolkata',
			utc: '+05:30',
		});
	});
});

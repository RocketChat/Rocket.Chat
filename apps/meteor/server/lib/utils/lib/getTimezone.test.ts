import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import type * as GetTimezone from './getTimezone';

const settingsGetMock = sinon.stub();

describe('getTimezone', () => {
	let getTimezone: typeof GetTimezone.getTimezone;

	before(async () => {
		mock.module('../../../settings', { exports: { settings: { get: settingsGetMock } } });
		({ getTimezone } = await import('./getTimezone'));
		mock.method(Temporal.Now, 'timeZoneId', () => 'America/Sao_Paulo');
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		settingsGetMock.reset();
	});

	it('returns the custom time zone when the setting asks for it', () => {
		settingsGetMock.withArgs('Default_Timezone_For_Reporting').returns('custom');
		settingsGetMock.withArgs('Default_Custom_Timezone').returns('Europe/Berlin');

		expect(getTimezone({ utcOffset: 5.5 })).to.equal('Europe/Berlin');
	});

	it("returns the server's time zone by default", () => {
		settingsGetMock.withArgs('Default_Timezone_For_Reporting').returns('server');

		expect(getTimezone({ utcOffset: 5.5 })).to.equal('America/Sao_Paulo');
	});

	describe("when the setting asks for the user's time zone", () => {
		beforeEach(() => {
			settingsGetMock.withArgs('Default_Timezone_For_Reporting').returns('user');
		});

		it("returns a zone with the user's offset", () => {
			expect(getTimezone({ utcOffset: 14 })).to.equal('Pacific/Kiritimati');
		});

		it('handles fractional offsets', () => {
			expect(getTimezone({ utcOffset: 5.5 })).to.equal('Asia/Kolkata');
			expect(getTimezone({ utcOffset: '5.75' })).to.equal('Asia/Kathmandu');
		});

		it('treats an offset of zero as an offset', () => {
			expect(getTimezone({ utcOffset: 0 })).to.equal('Africa/Abidjan');
			expect(getTimezone({ utcOffset: '0' })).to.equal('Africa/Abidjan');
		});

		it("returns the server's time zone when the user has no offset", () => {
			expect(getTimezone({})).to.equal('America/Sao_Paulo');
			expect(getTimezone(null)).to.equal('America/Sao_Paulo');
			expect(getTimezone({ utcOffset: null })).to.equal('America/Sao_Paulo');
			expect(getTimezone({ utcOffset: '' })).to.equal('America/Sao_Paulo');
		});

		it("returns the server's time zone when no zone can have the user's offset", () => {
			expect(getTimezone({ utcOffset: 'abc' })).to.equal('America/Sao_Paulo');
			expect(getTimezone({ utcOffset: 15 })).to.equal('America/Sao_Paulo');
		});
	});
});

import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import { ModuleMocker } from 'jest-mock';

import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';

const mocks = new ModuleMocker(globalThis);
const findOneByUserIdAndPhone = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const hasModule = mocks.fn();
const settingsGet = mocks.fn<(key: string) => unknown>();
const UID = 'uid';

const settingsOf = (over: Record<string, unknown> = {}) => {
	const values: Record<string, unknown> = {
		VoIP_TeamCollab_SIP_Integration_Normalize_Caller_Numbers: true,
		// Set, and expected to be ignored: a caller id names its own country or it names none.
		Exchange_Contacts_Default_Region: 'AR',
		...over,
	};
	settingsGet.mockImplementation((key: string) => values[key]);
};

describe('resolveCallerContact', () => {
	let resolveCallerContact: (typeof import('./resolveCallerContact'))['resolveCallerContact'];

	before(() => {
		mockModel('Contacts', { findOneByUserIdAndPhone });
		mock.module('@rocket.chat/license', { exports: { License: { hasModule } } });
		mock.module('../../../../server/settings', { exports: { settings: { get: settingsGet } } });
		({ resolveCallerContact } = requireFresh<typeof import('./resolveCallerContact')>(require, './resolveCallerContact'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		mocks.clearAllMocks();
		findOneByUserIdAndPhone.mockResolvedValue(null);
		hasModule.mockReturnValue(true);
		settingsOf();
	});

	describe('matching callers by their normalized number', () => {
		it('looks the caller up by the E.164 form of a number that carries its own country code', async () => {
			findOneByUserIdAndPhone.mockResolvedValue({ _id: 'c1', displayName: 'Ana' });

			await expect(resolveCallerContact(UID, '+54 11 4321-1000')).resolves.toEqual({ _id: 'c1', displayName: 'Ana' });
			expect(findOneByUserIdAndPhone).toHaveBeenCalledWith(UID, { e164: '+541143211000' }, undefined);
		});

		it('keys an international number off nothing but the number, so no setting decides which country it is', async () => {
			await resolveCallerContact(UID, '+44 20 7946 0958');

			expect(findOneByUserIdAndPhone).toHaveBeenCalledWith(UID, { e164: '+442079460958' }, undefined);
		});

		it('falls back to what arrived for a national number the configured region could have keyed', async () => {
			findOneByUserIdAndPhone.mockResolvedValue({ _id: 'c1', displayName: 'Ana' });

			await expect(resolveCallerContact(UID, '011 4321-1000')).resolves.toEqual({ _id: 'c1', displayName: 'Ana' });
			expect(findOneByUserIdAndPhone).toHaveBeenCalledWith(UID, { raw: '011 4321-1000' }, undefined);
		});

		it('falls back to what arrived for a caller id that is not a number at all', async () => {
			await resolveCallerContact(UID, 'anonymous');

			expect(findOneByUserIdAndPhone).toHaveBeenCalledWith(UID, { raw: 'anonymous' }, undefined);
		});
	});

	describe('matching callers by the number as it arrived', () => {
		beforeEach(() => settingsOf({ VoIP_TeamCollab_SIP_Integration_Normalize_Caller_Numbers: false }));

		it('looks the caller up by the number the PBX spelled, not a form of it', async () => {
			findOneByUserIdAndPhone.mockResolvedValue({ _id: 'c1', displayName: 'Ana' });

			await expect(resolveCallerContact(UID, '011 4321-1000')).resolves.toEqual({ _id: 'c1', displayName: 'Ana' });
			expect(findOneByUserIdAndPhone).toHaveBeenCalledWith(UID, { raw: '011 4321-1000' }, undefined);
		});

		it('asks for a caller id no region could have keyed, since matching it no longer depends on one', async () => {
			await resolveCallerContact(UID, 'anonymous');

			expect(findOneByUserIdAndPhone).toHaveBeenCalledWith(UID, { raw: 'anonymous' }, undefined);
		});
	});

	it('reaches Outlook contacts only while the module is licensed', async () => {
		hasModule.mockReturnValue(false);

		await resolveCallerContact(UID, '+54 11 4321-1000');

		expect(findOneByUserIdAndPhone).toHaveBeenCalledWith(UID, { e164: '+541143211000' }, 'local');
	});
});

import { mockModel } from '@rocket.chat/models/testing';

import { domainOfJid, toBareJid } from './jid';
import { createOrUpdateRoomOccupant, createOrUpdateXMPPUser } from './xmppUser';
import { InvalidJidError } from '../../errors';

const upsertXMPPUser = jest.fn();

describe('toBareJid', () => {
	it('strips the resource', () => {
		expect(toBareJid('alice@remote.tld/phone')).toBe('alice@remote.tld');
	});

	it('leaves a bare JID unchanged', () => {
		expect(toBareJid('alice@remote.tld')).toBe('alice@remote.tld');
	});
});

describe('domainOfJid', () => {
	it('extracts the domain from a full JID', () => {
		expect(domainOfJid('alice@remote.tld/phone')).toBe('remote.tld');
	});

	it('extracts the domain from a bare JID', () => {
		expect(domainOfJid('bob@conference.remote.tld')).toBe('conference.remote.tld');
	});
});

describe('createOrUpdateXMPPUser (addressing R9, R10)', () => {
	beforeAll(() => {
		mockModel('Users', { upsertXMPPUser: (...args: unknown[]) => upsertXMPPUser(...args) });
	});

	beforeEach(() => {
		upsertXMPPUser.mockReset().mockResolvedValue({ _id: 'u1' });
	});

	it('keeps one record per bare JID, whatever the resource', async () => {
		await createOrUpdateXMPPUser({ jid: 'alice@remote.tld/phone', name: 'ally' });

		expect(upsertXMPPUser).toHaveBeenCalledWith('alice@remote.tld', 'remote.tld', 'ally', undefined);
	});

	it('keys the record by the domain in its normalized spelling (addressing R4)', async () => {
		await createOrUpdateXMPPUser({ jid: 'alice@Remote.TLD' });

		expect(upsertXMPPUser).toHaveBeenCalledWith('alice@remote.tld', 'remote.tld', undefined, undefined);
	});

	it('keys the record by the localpart in lowercase, however the peer or the user spells it (addressing R3)', async () => {
		await createOrUpdateXMPPUser({ jid: 'Alice@remote.tld/phone' });

		expect(upsertXMPPUser).toHaveBeenCalledWith('alice@remote.tld', 'remote.tld', undefined, undefined);
	});

	it('hands no name over when no nick is known', async () => {
		await createOrUpdateXMPPUser({ jid: 'alice@remote.tld' });

		expect(upsertXMPPUser).toHaveBeenCalledWith('alice@remote.tld', 'remote.tld', undefined, undefined);
	});

	it('refuses an address that is not `local@domain`, which could be a local username (addressing R11)', async () => {
		for (const jid of ['admin', 'admin/x#room@conference.remote.tld', '@remote.tld', 'admin@', 'a@b@remote.tld']) {
			await expect(createOrUpdateXMPPUser({ jid })).rejects.toThrow(InvalidJidError);
		}
		expect(upsertXMPPUser).not.toHaveBeenCalled();
	});

	it('gives the record what its server is cleared for, and nothing for a server cleared for nothing (security-labels ADR SL-0003)', async () => {
		const clearance = [{ key: 'classification', values: ['SECRET'] }];
		const clearanceOf = async (origin: string) => (origin === 'remote.tld' ? clearance : undefined);
		await createOrUpdateXMPPUser({ jid: 'alice@remote.tld', clearanceOf });
		await createOrUpdateXMPPUser({ jid: 'carol@other.tld', clearanceOf });

		expect(upsertXMPPUser).toHaveBeenNthCalledWith(1, 'alice@remote.tld', 'remote.tld', undefined, clearance);
		expect(upsertXMPPUser).toHaveBeenNthCalledWith(2, 'carol@other.tld', 'other.tld', undefined, undefined);
	});
});

describe('createOrUpdateRoomOccupant (addressing R9)', () => {
	beforeAll(() => {
		mockModel('Users', { upsertXMPPUser: (...args: unknown[]) => upsertXMPPUser(...args) });
	});

	beforeEach(() => {
		upsertXMPPUser.mockReset().mockResolvedValue({ _id: 'u1' });
	});

	it('keeps the nick as the room spells it, so nicks that differ only in case are different occupants', async () => {
		await createOrUpdateRoomOccupant('Bob', 'Dev@Conference.Remote.TLD');
		await createOrUpdateRoomOccupant('bob', 'dev@conference.remote.tld');

		expect(upsertXMPPUser).toHaveBeenNthCalledWith(1, 'Bob#dev@conference.remote.tld', 'conference.remote.tld', 'Bob', undefined);
		expect(upsertXMPPUser).toHaveBeenNthCalledWith(2, 'bob#dev@conference.remote.tld', 'conference.remote.tld', 'bob', undefined);
	});
});

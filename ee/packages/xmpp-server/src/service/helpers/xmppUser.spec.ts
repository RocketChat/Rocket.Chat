import { mockModel } from '@rocket.chat/models/testing';

import { InvalidJidError } from '../../errors.js';
import { domainOfJid, toBareJid } from './jid.js';
import { createOrUpdateRemoteAuthor, createOrUpdateRoomOccupant, createOrUpdateXMPPUser } from './xmppUser.js';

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

		expect(upsertXMPPUser).toHaveBeenCalledWith('alice@remote.tld', 'remote.tld', 'ally');
	});

	it('keys the record by the domain in its normalized spelling (addressing R4)', async () => {
		await createOrUpdateXMPPUser({ jid: 'alice@Remote.TLD' });

		expect(upsertXMPPUser).toHaveBeenCalledWith('alice@remote.tld', 'remote.tld', undefined);
	});

	it('keys the record by the localpart in lowercase, however the peer or the user spells it (addressing R3)', async () => {
		await createOrUpdateXMPPUser({ jid: 'Alice@remote.tld/phone' });

		expect(upsertXMPPUser).toHaveBeenCalledWith('alice@remote.tld', 'remote.tld', undefined);
	});

	it('hands no name over when no nick is known', async () => {
		await createOrUpdateXMPPUser({ jid: 'alice@remote.tld' });

		expect(upsertXMPPUser).toHaveBeenCalledWith('alice@remote.tld', 'remote.tld', undefined);
	});

	it('refuses an address that is not `local@domain`, which could be a local username (addressing R11)', async () => {
		for (const jid of ['admin', 'admin/x#room@conference.remote.tld', '@remote.tld', 'admin@', 'a@b@remote.tld']) {
			await expect(createOrUpdateXMPPUser({ jid })).rejects.toThrow(InvalidJidError);
		}
		expect(upsertXMPPUser).not.toHaveBeenCalled();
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

		expect(upsertXMPPUser).toHaveBeenNthCalledWith(1, 'Bob#dev@conference.remote.tld', 'conference.remote.tld', 'Bob');
		expect(upsertXMPPUser).toHaveBeenNthCalledWith(2, 'bob#dev@conference.remote.tld', 'conference.remote.tld', 'bob');
	});
});

describe('createOrUpdateRemoteAuthor (remote-muc R6)', () => {
	beforeAll(() => {
		mockModel('Users', { upsertXMPPUser: (...args: unknown[]) => upsertXMPPUser(...args) });
	});

	beforeEach(() => {
		upsertXMPPUser.mockReset().mockResolvedValue({ _id: 'u1' });
	});

	it('keeps the record of the disclosed real JID, or of the nick in that room, under the nick as name', async () => {
		await createOrUpdateRemoteAuthor({ roomJid: 'dev@conference.remote.tld', nick: 'Bob', fromJid: 'bob@remote.tld/phone' });
		await createOrUpdateRemoteAuthor({ roomJid: 'dev@conference.remote.tld', nick: 'Bob' });

		expect(upsertXMPPUser).toHaveBeenNthCalledWith(1, 'bob@remote.tld', 'remote.tld', 'Bob');
		expect(upsertXMPPUser).toHaveBeenNthCalledWith(2, 'Bob#dev@conference.remote.tld', 'conference.remote.tld', 'Bob');
	});
});

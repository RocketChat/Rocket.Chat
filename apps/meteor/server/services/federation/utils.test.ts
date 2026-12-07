import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../tests/mocks/utils/requireFresh';

const settingsGet = sinon.stub();
const findByUsernamesIgnoringCase = sinon.stub();

let isXMPPServerEnabled: typeof import('./utils').isXMPPServerEnabled;
let filterXMPPJids: typeof import('./utils').filterXMPPJids;
let resolveXMPPUsernames: typeof import('./utils').resolveXMPPUsernames;

describe('utils', () => {
	before(() => {
		mock.module('../../settings', { exports: { settings: { get: settingsGet } } });
		({ isXMPPServerEnabled, filterXMPPJids, resolveXMPPUsernames } = requireFresh<typeof import('./utils')>(require, './utils'));
	});

	after(() => mock.restoreAll());

	describe('isXMPPServerEnabled', () => {
		const given = (enabled: boolean, domain: string) => {
			settingsGet.withArgs('XMPP_Server_Enabled').returns(enabled);
			settingsGet.withArgs('XMPP_Server_Domain').returns(domain);
		};

		beforeEach(() => settingsGet.reset());

		it('is enabled with a domain the server can serve', () => {
			given(true, 'chat.example.com');
			expect(isXMPPServerEnabled()).to.be.true;
		});

		it('is enabled with a padded domain, which the server trims', () => {
			given(true, ' chat.example.com ');
			expect(isXMPPServerEnabled()).to.be.true;
		});

		['', '   ', 'exa mple.com', 'chat..example.com'].forEach((domain) => {
			it(`is disabled with the domain ${JSON.stringify(domain)}, which the server refuses`, () => {
				given(true, domain);
				expect(isXMPPServerEnabled()).to.be.false;
			});
		});

		it('is disabled when the toggle is off', () => {
			given(false, 'chat.example.com');
			expect(isXMPPServerEnabled()).to.be.false;
		});
	});

	describe('filterXMPPJids', () => {
		before(() => {
			mockModel('Users', { findByUsernamesIgnoringCase });
		});

		const holders = (users: object[]) => findByUsernamesIgnoringCase.returns({ toArray: async () => users });

		beforeEach(() => findByUsernamesIgnoringCase.reset());

		it('keeps a JID no user holds, and one a remote XMPP user holds', async () => {
			holders([{ username: 'bob@xmpp.example', xmppFederation: { version: 1, origin: 'xmpp.example' } }]);
			expect(await filterXMPPJids(['alice@xmpp.example', 'bob@xmpp.example'])).to.deep.equal(['alice@xmpp.example', 'bob@xmpp.example']);
		});

		it('drops a JID-shaped username a local user holds, whatever its case (addressing R12)', async () => {
			holders([{ username: 'Carol@Corp.Example' }]);
			expect(await filterXMPPJids(['carol@corp.example', 'alice@xmpp.example'])).to.deep.equal(['alice@xmpp.example']);
		});

		it('ignores usernames not shaped like a bare JID, without a lookup', async () => {
			expect(await filterXMPPJids(['alice', 'room/resource'])).to.deep.equal([]);
			expect(findByUsernamesIgnoringCase.called).to.be.false;
		});
	});

	describe('resolveXMPPUsernames', () => {
		before(() => {
			mockModel('Users', { findByUsernamesIgnoringCase });
		});

		const holders = (users: object[]) => findByUsernamesIgnoringCase.returns({ toArray: async () => users });

		beforeEach(() => findByUsernamesIgnoringCase.reset());

		it('names the local holder of a JID-shaped username however its case or domain was spelled (addressing R4, R12)', async () => {
			holders([{ username: 'Carol@Corp.Example' }, { username: 'alice@corp.example' }]);

			expect(await resolveXMPPUsernames(['carol@corp.example', 'alice@CORP.example.', 'owner'])).to.deep.equal({
				usernames: ['Carol@Corp.Example', 'alice@corp.example', 'owner'],
				jids: [],
			});
			expect(findByUsernamesIgnoringCase.firstCall.args[0]).to.include.members(['alice@CORP.example.', 'alice@corp.example']);
		});

		it('names the XMPP account of a JID no local user holds, with its domain normalized (addressing R4)', async () => {
			holders([{ username: 'bob@xmpp.example', xmppFederation: { version: 1, origin: 'xmpp.example' } }]);

			expect(await resolveXMPPUsernames(['bob@XMPP.example.', 'dave@xmpp.example', 'dave@xmpp.example.'])).to.deep.equal({
				usernames: ['bob@xmpp.example', 'dave@xmpp.example', 'dave@xmpp.example'],
				jids: ['bob@xmpp.example', 'dave@xmpp.example'],
			});
		});

		it('prefers the local holder spelled exactly as typed', async () => {
			holders([{ username: 'carol@corp.example' }, { username: 'Carol@Corp.Example' }]);

			expect((await resolveXMPPUsernames(['Carol@Corp.Example'])).usernames).to.deep.equal(['Carol@Corp.Example']);
		});

		it('returns usernames not shaped like a bare JID unchanged, without a lookup', async () => {
			expect(await resolveXMPPUsernames(['alice', 'room/resource'])).to.deep.equal({ usernames: ['alice', 'room/resource'], jids: [] });
			expect(findByUsernamesIgnoringCase.called).to.be.false;
		});
	});
});

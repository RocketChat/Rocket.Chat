import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';

const settings = { get: sinon.stub<[string], unknown>() };

describe('MCP HTTP transport validation', () => {
	let isMcpOriginAllowed: (typeof import('./transport'))['isMcpOriginAllowed'];
	let isMcpProtocolVersionSupported: (typeof import('./transport'))['isMcpProtocolVersionSupported'];
	let supportsMcpBatching: (typeof import('./transport'))['supportsMcpBatching'];

	before(() => {
		mock.module('../../../../server/settings/cached', { exports: { settings } });
		({ isMcpOriginAllowed, isMcpProtocolVersionSupported, supportsMcpBatching } = requireFresh<typeof import('./transport')>(
			require,
			'./transport',
		));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		settings.get.callsFake((setting) => {
			switch (setting) {
				case 'Site_Url':
					return 'https://chat.example.com/';
				case 'API_Enable_CORS':
					return true;
				case 'API_CORS_Origin':
					return 'https://client.example, https://other.example/path';
				default:
					return undefined;
			}
		});
	});

	it('allows non-browser, same-origin, and explicitly configured browser requests', () => {
		expect(isMcpOriginAllowed(null)).to.equal(true);
		expect(isMcpOriginAllowed('https://chat.example.com')).to.equal(true);
		expect(isMcpOriginAllowed('https://client.example')).to.equal(true);
		expect(isMcpOriginAllowed('https://other.example')).to.equal(true);
	});

	it('rejects malformed, untrusted, and wildcard-only browser origins', () => {
		expect(isMcpOriginAllowed('not-an-origin')).to.equal(false);
		expect(isMcpOriginAllowed('https://attacker.example')).to.equal(false);

		settings.get.callsFake((setting) => {
			if (setting === 'Site_Url') {
				return 'https://chat.example.com';
			}
			if (setting === 'API_Enable_CORS') {
				return true;
			}
			if (setting === 'API_CORS_Origin') {
				return '*';
			}
			return undefined;
		});

		expect(isMcpOriginAllowed('https://attacker.example')).to.equal(false);
	});

	it('accepts an absent or supported protocol version only', () => {
		expect(isMcpProtocolVersionSupported(null)).to.equal(true);
		expect(isMcpProtocolVersionSupported('2025-11-25')).to.equal(true);
		expect(isMcpProtocolVersionSupported('2099-01-01')).to.equal(false);
	});

	it('only accepts JSON-RPC batches for the 2025-03-26 transport revision', () => {
		expect(supportsMcpBatching(null)).to.equal(true);
		expect(supportsMcpBatching('2025-03-26')).to.equal(true);
		expect(supportsMcpBatching('2025-06-18')).to.equal(false);
		expect(supportsMcpBatching('2025-11-25')).to.equal(false);
	});
});

import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const sandbox = sinon.createSandbox();

const settingValues = new Map<string, unknown>();
const validate = sandbox.stub();
const CredentialTokens = { create: sandbox.stub() };

let middlewareCAS: any;

const request = (url: string) =>
	new Promise<{ next: sinon.SinonStub; body?: string; headers?: Record<string, string> }>((resolve) => {
		const next = sandbox.stub().callsFake(() => resolve({ next }));
		let headers: Record<string, string> | undefined;
		const res = {
			writeHead: (_status: number, responseHeaders: Record<string, string>) => {
				headers = responseHeaders;
			},
			end: (body: string) => resolve({ next, body, headers }),
		};
		middlewareCAS({ url }, res, next);
	});

const casAnswers = (...answer: unknown[]) => validate.callsFake((_options, _ticket, callback) => callback(...answer));

describe('middlewareCAS', () => {
	before(async () => {
		mock.module('@rocket.chat/cas-validate', { exports: { validate } });
		mock.module('@rocket.chat/random', { exports: { Random: { id: () => 'server-login-token' } } });
		mock.module('../../settings', { exports: { settings: { get: (key: string) => settingValues.get(key) } } });
		mock.module('../utils/getURL', { exports: { getWorkspaceURL: (path: string) => `https://chat.example.com/${path}` } });
		({ middlewareCAS } = await import('./middleware'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('CredentialTokens', CredentialTokens);
	});

	beforeEach(() => {
		sandbox.reset();
		CredentialTokens.create.resolves();
		settingValues.clear();
		settingValues.set('CAS_enabled', true);
		settingValues.set('CAS_base_url', 'https://sso.example.com/cas');
		settingValues.set('CAS_version', '2.0');
	});

	it('should hand every other request to the next handler', async () => {
		const { next, body } = await request('/api/v1/me?x=1');

		expect(next.calledOnce).to.be.true;
		expect(body).to.be.undefined;
		expect(validate.called).to.be.false;
	});

	it('should close the login popup without validating when the URL carries no credential token', async () => {
		const { next, body } = await request('/_cas/?ticket=ST-1');

		expect(body).to.include('window.close()');
		expect(next.called).to.be.false;
		expect(validate.called).to.be.false;
	});

	it('should close the login popup without validating the ticket while CAS is disabled', async () => {
		settingValues.set('CAS_enabled', false);

		const { body } = await request('/_cas/credential-token?ticket=ST-1');

		expect(body).to.include('window.close()');
		expect(validate.called).to.be.false;
		expect(CredentialTokens.create.called).to.be.false;
	});

	it('should take a callback URL that carries no query string for this middleware, not for another handler', async () => {
		casAnswers(undefined, false);

		const { next, body } = await request('/_cas/credential-token');

		expect(next.called).to.be.false;
		expect(body).to.include('window.close()');
		expect(validate.calledOnce).to.be.true;
	});

	it('should validate the ticket for this workspace and keep the CAS user and attributes under a token the server creates', async () => {
		casAnswers(undefined, true, 'alice', { attributes: { mail: ['alice@example.com'] } });

		const { body } = await request('/_cas/credential-token?ticket=ST-1');

		const [options, ticket] = validate.firstCall.args;
		expect(options).to.deep.equal({
			base_url: 'https://sso.example.com/cas',
			version: 2,
			service: 'https://chat.example.com/_cas/credential-token',
		});
		expect(ticket).to.equal('ST-1');
		expect(CredentialTokens.create.calledOnceWith('server-login-token', { username: 'alice', attributes: { mail: ['alice@example.com'] } }))
			.to.be.true;
		expect(body).to.include('data-rc-cas-token="server-login-token"');
	});

	it('should validate the ticket as the CAS server issued it, decoded from the URL', async () => {
		casAnswers(undefined, false);

		await request('/_cas/credential-token?lang=en&ticket=ST-1%2Fa+b%3D');

		expect(validate.firstCall.args[1]).to.equal('ST-1/a b=');
	});

	it('should never keep the login under the value taken from the URL, which the caller of the link chooses', async () => {
		casAnswers(undefined, true, 'alice');

		const { body } = await request('/_cas/attacker-chosen-token?ticket=ST-1');

		expect(CredentialTokens.create.calledOnce).to.be.true;
		expect(CredentialTokens.create.firstCall.args[0]).to.equal('server-login-token');
		expect(body).to.not.include('attacker-chosen-token');
	});

	it('should hand the popup a page that relays the token through a same-origin script, since inline scripts are not allowed', async () => {
		casAnswers(undefined, true, 'alice');

		const { body } = await request('/_cas/credential-token?ticket=ST-1');

		expect(body).to.include('<script src="relay.js"></script>');
		expect(body).to.not.include('window.close()');
	});

	it('should keep only the username from a CAS 1.0 server', async () => {
		settingValues.set('CAS_version', '1.0');
		casAnswers(undefined, true, 'alice');

		await request('/_cas/credential-token?ticket=ST-1');

		expect(validate.firstCall.args[0].version).to.equal(1);
		expect(CredentialTokens.create.calledOnceWith('server-login-token', { username: 'alice' })).to.be.true;
	});

	it('should store nothing when the CAS server rejects the ticket', async () => {
		casAnswers(undefined, false);

		const { body } = await request('/_cas/credential-token?ticket=ST-forged');

		expect(CredentialTokens.create.called).to.be.false;
		expect(body).to.include('window.close()');
		expect(body).to.not.include('data-rc-cas-token');
	});

	it('should store nothing when the CAS server cannot be reached', async () => {
		casAnswers(new Error('ECONNREFUSED'));

		const { body } = await request('/_cas/credential-token?ticket=ST-1');

		expect(CredentialTokens.create.called).to.be.false;
		expect(body).to.include('window.close()');
		expect(body).to.not.include('data-rc-cas-token');
	});

	it('should close the popup instead of failing the request when the CAS server URL is invalid', async () => {
		validate.throws(new Error('Only https CAS servers are supported.'));

		const { next, body } = await request('/_cas/credential-token?ticket=ST-1');

		expect(body).to.include('window.close()');
		expect(next.called).to.be.false;
		expect(CredentialTokens.create.called).to.be.false;
	});

	describe('relay script', () => {
		it('should serve a script that posts the token to the opener of the popup and only to this origin', async () => {
			const { next, body, headers } = await request('/_cas/relay.js');

			expect(headers?.['Content-Type']).to.equal('application/javascript');
			expect(body).to.include('window.opener.postMessage');
			expect(body).to.include('window.location.origin');
			expect(body).to.not.include("'*'");
			expect(next.called).to.be.false;
		});

		it('should not treat the script as a login callback', async () => {
			casAnswers(undefined, true, 'alice');

			await request('/_cas/relay.js?ticket=ST-1');

			expect(validate.called).to.be.false;
			expect(CredentialTokens.create.called).to.be.false;
		});

		it('should not be cached', async () => {
			const { headers } = await request('/_cas/relay.js');

			expect(headers?.['Cache-Control']).to.equal('no-store');
		});
	});
});

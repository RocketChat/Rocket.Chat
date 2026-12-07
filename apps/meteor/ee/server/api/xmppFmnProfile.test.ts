import { before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

type Route = { options: Record<string, any>; action: (this: Record<string, unknown>) => Promise<any> };

const routes: Record<string, Route> = {};
const fmnProfileStatus = sinon.stub();

before(async () => {
	mock.module('@rocket.chat/core-services', { namedExports: { XMPPServer: { fmnProfileStatus } } });
	mock.module('../../../server/api/api', {
		namedExports: {
			API: {
				v1: {
					get: (path: string, options: Route['options'], action: Route['action']) => {
						routes[path] = { options, action };
					},
					success: (body: unknown) => ({ statusCode: 200, body }),
				},
			},
		},
	});
	await import('./xmppFmnProfile');
});

describe('xmpp/fmn-profile', () => {
	beforeEach(() => fmnProfileStatus.reset());

	it('is read by those who may read the privileged settings, under the federation licence', () => {
		const { options } = routes['xmpp/fmn-profile'];

		expect(options.authRequired).to.be.true;
		expect(options.permissionsRequired).to.deep.equal(['view-privileged-setting']);
		expect(options.license).to.deep.equal(['federation']);
	});

	it("answers with the XMPP service's report of the profile and its deviations", async () => {
		fmnProfileStatus.resolves({ on: true, deviations: [{ id: 'revocation', detail: 'No certificate revocation list' }] });

		const result = await routes['xmpp/fmn-profile'].action.call({});

		expect(result.body).to.deep.equal({ on: true, deviations: [{ id: 'revocation', detail: 'No certificate revocation list' }] });
	});

	it('validates the report it answers with', () => {
		const validate = routes['xmpp/fmn-profile'].options.response[200];

		expect(validate({ success: true, on: false, deviations: [] })).to.be.true;
		expect(validate({ success: true, on: true, deviations: [{ id: 'tls' }] })).to.be.false;
	});
});

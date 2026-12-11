import { before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

type Route = { options: Record<string, any>; action: (this: Record<string, unknown>) => Promise<any> };

const routes: Record<string, Route> = {};
const XMPPServer = {
	saveXmppForm: sinon.stub(),
	importXmppTestForm: sinon.stub(),
	retractXmppForm: sinon.stub(),
	submitXmppForm: sinon.stub(),
};
const XmppForms = {
	findPaginatedByText: sinon.stub(),
	findOneById: sinon.stub(),
	findByRoomId: sinon.stub(),
};
const Rooms = { findByIds: sinon.stub(), findOneById: sinon.stub() };
const isXMPPServerEnabled = sinon.stub();
const canAccessRoomAsync = sinon.stub();
const canSendMessageAsync = sinon.stub();
const settingValues: Record<string, unknown> = {};

const cursor = <T>(items: T[]) => ({ toArray: async () => items });

const FORM = {
	_id: 'f1',
	_updatedAt: new Date('2026-12-07T10:00:00Z'),
	slug: 'sitrep',
	title: 'SITREP',
	rid: 'ops',
	fields: [{ var: 'unit', label: 'Unit', type: 'text-single', required: true }],
	version: 2,
	subscriptions: [{ jid: 'bob@peer.tld', bareJid: 'bob@peer.tld', subid: 's1', ts: new Date() }],
	createdAt: new Date(),
	createdBy: { _id: 'admin' },
	updatedBy: { _id: 'admin', username: 'admin' },
};

before(async () => {
	const register = (path: string, options: Route['options'], action: Route['action']) => {
		routes[path] = { options, action };
	};
	const chain: Record<string, unknown> = {};
	chain.get = (...args: Parameters<typeof register>) => {
		register(...args);
		return chain;
	};
	chain.post = chain.get;
	mock.module('@rocket.chat/core-services', { namedExports: { XMPPServer } });
	mock.module('@rocket.chat/models', { namedExports: { XmppForms, Rooms } });
	mock.module('@rocket.chat/xmpp-server', {
		namedExports: {
			normalizeDomain: (domain: string) => domain.toLowerCase(),
			formTemplateNodeOf: (domain: string, slug: string) => `fdp/template/${domain}/${slug}`,
		},
	});
	mock.module('../../../../server/services/federation/utils', { namedExports: { isXMPPServerEnabled } });
	mock.module('../../../../server/lib/authorization/canAccessRoom', { namedExports: { canAccessRoomAsync } });
	mock.module('../../../../server/lib/authorization/canSendMessage', { namedExports: { canSendMessageAsync } });
	mock.module('../../../../server/settings', { namedExports: { settings: { get: (key: string) => settingValues[key] } } });
	mock.module('../../../../server/api/lib/getPaginationItems', {
		namedExports: {
			getPaginationItems: async ({ offset, count }: { offset?: number; count?: number }) => ({ offset: offset ?? 0, count: count ?? 25 }),
		},
	});
	mock.module('../../../../server/api/api', {
		namedExports: {
			API: {
				v1: {
					...chain,
					success: (body: unknown) => ({ statusCode: 200, body }),
					forbidden: () => ({ statusCode: 403, body: { success: false } }),
					failure: (error: string, errorType: string, _stack: undefined, extra: { details: unknown }) => ({
						statusCode: 400,
						body: { success: false, error, errorType, details: extra.details },
					}),
				},
			},
		},
	});
	await import('./forms');
});

const call = (path: string, params: Record<string, unknown>) =>
	routes[path].action.call({ userId: 'u1', user: { _id: 'u1', username: 'alice' }, bodyParams: params, queryParams: params });

describe('xmpp forms endpoints (fmn-spiral-6 pubsub-forms)', () => {
	beforeEach(() => {
		[...Object.values(XMPPServer), ...Object.values(XmppForms), ...Object.values(Rooms)].forEach((stub) => stub.reset());
		[isXMPPServerEnabled, canAccessRoomAsync, canSendMessageAsync].forEach((stub) => stub.reset());
		isXMPPServerEnabled.returns(true);
		Object.assign(settingValues, { XMPP_Server_Domain: 'rc.tld', XMPP_Server_Forms: true });
		Rooms.findByIds.returns(cursor([{ _id: 'ops', name: 'ops', fname: 'Operations' }]));
	});

	it('R11: administration needs the manage-xmpp-forms permission under the federation licence', () => {
		for (const path of ['xmpp/forms.list', 'xmpp/forms.info', 'xmpp/forms.save', 'xmpp/forms.importTestForm', 'xmpp/forms.retract']) {
			const { options } = routes[path];
			expect(options.authRequired, path).to.be.true;
			expect(options.license, path).to.deep.equal(['federation']);
			expect(options.permissionsRequired, path).to.deep.equal(['manage-xmpp-forms']);
		}
		for (const path of ['xmpp/forms.forRoom', 'xmpp/forms.submit']) {
			expect(routes[path].options.permissionsRequired, path).to.be.undefined;
			expect(routes[path].options.authRequired, path).to.be.true;
		}
	});

	it('R11: lists forms with their room, node and subscriber count, never the subscribers themselves', async () => {
		XmppForms.findPaginatedByText.returns({ cursor: cursor([FORM]), totalCount: Promise.resolve(1) });

		const result = await call('xmpp/forms.list', { text: 'sit' });

		expect(XmppForms.findPaginatedByText.calledWith('sit')).to.be.true;
		expect(result.body).to.deep.equal({
			forms: [
				{
					_id: 'f1',
					slug: 'sitrep',
					title: 'SITREP',
					rid: 'ops',
					roomName: 'Operations',
					fields: FORM.fields,
					version: 2,
					node: 'fdp/template/rc.tld/sitrep',
					subscribers: 1,
					updatedAt: '2026-12-07T10:00:00.000Z',
					updatedBy: { _id: 'admin', username: 'admin' },
				},
			],
			service: 'pubsub.rc.tld',
			count: 1,
			offset: 0,
			total: 1,
		});
	});

	it('R11: saves a form as the administrator, and answers a refusal as a translatable error naming the field', async () => {
		XMPPServer.saveXmppForm.resolves({ ok: false, reason: 'invalid-definition', detail: 'options', field: 'status' });

		const result = await call('xmpp/forms.save', { formId: 'f1', slug: 'sitrep', title: 'SITREP', rid: 'ops', fields: FORM.fields });

		expect(
			XMPPServer.saveXmppForm.calledWith(
				{ _id: 'u1', username: 'alice' },
				{ slug: 'sitrep', title: 'SITREP', rid: 'ops', fields: FORM.fields },
				'f1',
			),
		).to.be.true;
		expect(result.body).to.include({ error: 'error-xmpp-form-invalid-definition' });
		expect(result.body.details).to.deep.equal({ reason: 'invalid-definition', detail: 'options', field: 'status' });
	});

	it('R11, R12: changes nothing while the XMPP server is off', async () => {
		isXMPPServerEnabled.returns(false);

		const imported = await call('xmpp/forms.importTestForm', { rid: 'ops' });
		const retracted = await call('xmpp/forms.retract', { formId: 'f1' });

		expect(imported.body.error).to.equal('error-xmpp-form-forms-off');
		expect(retracted.body.error).to.equal('error-xmpp-form-forms-off');
		expect(XMPPServer.importXmppTestForm.called || XMPPServer.retractXmppForm.called).to.be.false;
	});

	it('R12: imports the test form into the room chosen', async () => {
		XMPPServer.importXmppTestForm.resolves({ ok: true, form: { ...FORM, slug: 'sitrep-test' } });

		const result = await call('xmpp/forms.importTestForm', { rid: 'ops' });

		expect(XMPPServer.importXmppTestForm.calledWith({ _id: 'u1', username: 'alice' }, 'ops')).to.be.true;
		expect(result.body.form).to.include({ slug: 'sitrep-test', node: 'fdp/template/rc.tld/sitrep-test' });
	});

	it('R9: a room offers its forms to whoever can see it, and none while forms are off', async () => {
		Rooms.findOneById.resolves({ _id: 'ops' });
		XmppForms.findByRoomId.returns(cursor([FORM]));
		canAccessRoomAsync.resolves(true);

		const offered = await call('xmpp/forms.forRoom', { rid: 'ops' });
		canAccessRoomAsync.resolves(false);
		const hidden = await call('xmpp/forms.forRoom', { rid: 'ops' });
		settingValues.XMPP_Server_Forms = false;
		const off = await call('xmpp/forms.forRoom', { rid: 'ops' });

		expect(offered.body.forms).to.have.length(1);
		expect(hidden.statusCode).to.equal(403);
		expect(off.body).to.deep.equal({ forms: [] });
	});

	it('R9: a user who may not post in the room may not fill in its form', async () => {
		XmppForms.findOneById.resolves({ _id: 'f1', rid: 'ops' });
		canSendMessageAsync.rejects(new Error('error-not-allowed'));

		const result = await call('xmpp/forms.submit', { formId: 'f1', values: { unit: ['1-BN'] } });

		expect(result.statusCode).to.equal(403);
		expect(XMPPServer.submitXmppForm.called).to.be.false;
	});

	it('R9: submits as the user, with the label chosen, and keeps the error a refused label came with', async () => {
		XmppForms.findOneById.resolves({ _id: 'f1', rid: 'ops' });
		canSendMessageAsync.resolves({ _id: 'ops' });
		const securityLabel = { policyId: 'p', classification: 1, categories: [] };
		XMPPServer.submitXmppForm.onFirstCall().resolves({ ok: true, mid: 'm1' });
		XMPPServer.submitXmppForm.onSecondCall().resolves({ ok: false, reason: 'refused', detail: 'error-security-label-above-clearance' });

		const sent = await call('xmpp/forms.submit', { formId: 'f1', values: { unit: ['1-BN'] }, securityLabel });
		const refused = await call('xmpp/forms.submit', { formId: 'f1', values: { unit: ['1-BN'] }, securityLabel });

		expect(XMPPServer.submitXmppForm.firstCall.args).to.deep.equal(['u1', 'f1', { unit: ['1-BN'] }, securityLabel]);
		expect(sent.body).to.deep.equal({ mid: 'm1' });
		expect(refused.body.error).to.equal('error-security-label-above-clearance');
	});

	it('R9, R11: validates what it is sent', () => {
		const save = routes['xmpp/forms.save'].options.body;
		const submit = routes['xmpp/forms.submit'].options.body;

		expect(save({ slug: 'sitrep', title: 'SITREP', rid: 'ops', fields: FORM.fields })).to.be.true;
		expect(save({ slug: 'sitrep', title: 'SITREP', rid: 'ops', fields: [] })).to.be.false;
		expect(save({ slug: 'sitrep', title: 'SITREP', rid: 'ops', fields: [{ ...FORM.fields[0], type: 'file' }] })).to.be.false;
		expect(submit({ formId: 'f1', values: { unit: ['1-BN'] } })).to.be.true;
		expect(submit({ formId: 'f1', values: { unit: '1-BN' } })).to.be.false;
	});
});

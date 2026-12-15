import type { IXmppForm } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import type { XMPPServer } from '../XMPPServer';
import { SITREP_TEST_FORM } from './helpers/formDefinition';
import { FORM_SUBSCRIPTIONS_MAX, PubSubForms } from './pubsubForms';
import type { PubSubFormsDeps } from './pubsubForms';

const permittedXmppPeers = jest.fn();
const encodeXmppLabel = jest.fn();
const sendMessageWithValidation = jest.fn();

jest.mock('@rocket.chat/core-services', () => ({
	Abac: {
		permittedXmppPeers: (...args: unknown[]) => permittedXmppPeers(...args),
		encodeXmppLabel: (...args: unknown[]) => encodeXmppLabel(...args),
	},
	Message: { sendMessageWithValidation: (...args: unknown[]) => sendMessageWithValidation(...args) },
	isClientSafeError: (err: { errorType?: string }) => err?.errorType === 'Meteor.Error',
}));

const stanza = (text: string): Element => parse(text) as unknown as Element;
const cursor = <T>(items: T[]) => ({ toArray: async () => items });

const ACTOR = { _id: 'admin', username: 'admin' };
const ROOM = { _id: 'ops', t: 'c', name: 'ops' };
const LABELLED_ROOM = { _id: 'secret', t: 'p', name: 'secret', abacAttributes: [{ key: 'level', values: ['secret'] }] };
const NAME = 'rc.tld/sitrep-test';

const FORM: IXmppForm = {
	_id: 'form1',
	_updatedAt: new Date(),
	...SITREP_TEST_FORM,
	rid: ROOM._id,
	version: 2,
	subscriptions: [
		{ jid: 'bob@peer.tld/phone', bareJid: 'bob@peer.tld', subid: 's1', ts: new Date() },
		{ jid: 'eve@blocked.tld', bareJid: 'eve@blocked.tld', subid: 's2', ts: new Date() },
	],
	createdAt: new Date(),
	createdBy: ACTOR,
	updatedBy: ACTOR,
};

const VALID_FIELDS = [
	{ var: 'unit', label: 'Reporting unit', type: 'text-single' as const, values: ['1-BN'] },
	{ var: 'dtg', label: 'Date-time group', type: 'datetime' as const, values: ['2026-12-07T10:00:00Z'] },
	{ var: 'location', label: 'Location', type: 'text-single' as const, values: ['Grid 123'] },
	{ var: 'status', label: 'Overall status', type: 'list-single' as const, values: ['green'] },
];

const fakeServer = () =>
	({
		isRunning: true,
		notifyFormItem: jest.fn(async () => undefined),
		notifyFormDeleted: jest.fn(async () => undefined),
	}) as unknown as XMPPServer & { notifyFormItem: jest.Mock; notifyFormDeleted: jest.Mock };

const setup = (overrides: Partial<PubSubFormsDeps> = {}) => {
	const server = fakeServer();
	const deps = {
		server: () => server,
		domain: () => 'rc.tld',
		allowList: () => ['peer.tld', 'other.tld'],
		securityLabelsOn: () => false,
		hasClearance: jest.fn(async () => true),
		clearanceOf: jest.fn(async () => undefined),
		admittedByClearance: jest.fn(async () => true),
		decideLabel: jest.fn(async () => ({ accept: true as const })),
		remoteUser: jest.fn(async (jid: string) => ({ _id: 'remote', username: jid }) as never),
		logger: { warn: jest.fn(), error: jest.fn() },
		...overrides,
	} satisfies PubSubFormsDeps;
	return { forms: new PubSubForms(deps), deps, server };
};

const mockForm = (form: IXmppForm | null = FORM, room: Record<string, unknown> | null = ROOM, extra: Record<string, jest.Mock> = {}) => {
	mockModel('XmppForms', {
		findOneBySlug: jest.fn().mockResolvedValue(form),
		findOneById: jest.fn().mockResolvedValue(form),
		findAllByTitle: jest.fn(() => cursor(form ? [form] : [])),
		...extra,
	});
	mockModel('Rooms', {
		findOneById: jest.fn().mockResolvedValue(room),
		findByIds: jest.fn(() => cursor(room ? [room] : [])),
	});
};

beforeEach(() => {
	permittedXmppPeers.mockReset();
	encodeXmppLabel.mockReset();
	sendMessageWithValidation.mockReset();
	sendMessageWithValidation.mockImplementation(async (_author, message) => ({ _id: 'm1', ...message }));
});

describe('publishing forms (fmn-spiral-6 pubsub-forms R11, R12)', () => {
	it('R12: imports the SITREP test form into a room as version 1', async () => {
		const insertOne = jest.fn().mockResolvedValue({ insertedId: 'new' });
		mockForm(null, ROOM, { insertOne, findOneById: jest.fn().mockResolvedValue({ ...FORM, _id: 'new', version: 1 }) });
		const { forms } = setup();

		const outcome = await forms.importTestForm(ACTOR, ROOM._id);

		expect(outcome).toMatchObject({ ok: true, form: { _id: 'new' } });
		expect(insertOne).toHaveBeenCalledWith(expect.objectContaining({ slug: 'sitrep-test', rid: ROOM._id, version: 1, subscriptions: [] }));
	});

	it('R11: refuses a slug another form holds', async () => {
		mockForm(FORM, ROOM, { insertOne: jest.fn() });
		const { forms } = setup();

		await expect(forms.importTestForm(ACTOR, ROOM._id)).resolves.toEqual({ ok: false, reason: 'slug-taken' });
	});

	it.each([
		['a direct message', { _id: 'dm', t: 'd' }],
		['an encrypted room', { ...ROOM, encrypted: true }],
		['a mirror of a remote room', { ...ROOM, xmppFederation: { role: 'remote-muc', muc: 'ops@conference.peer.tld' } }],
		['a room that does not exist', null],
	])('D7: refuses %s as the room completed forms land in', async (_case, room) => {
		mockForm(null, room, { insertOne: jest.fn() });
		const { forms } = setup();

		await expect(forms.importTestForm(ACTOR, 'dm')).resolves.toEqual({ ok: false, reason: 'invalid-room' });
	});

	it('R11: an edit keeps the slug the form was published under', async () => {
		const updateDefinitionById = jest.fn().mockResolvedValue({ ...FORM, version: 3 });
		mockForm(FORM, ROOM, { updateDefinitionById });
		const { forms } = setup();

		await forms.save(ACTOR, { ...SITREP_TEST_FORM, slug: 'renamed', title: 'SITREP v3', rid: ROOM._id }, FORM._id);

		expect(updateDefinitionById).toHaveBeenCalledWith(
			FORM._id,
			expect.objectContaining({ slug: 'sitrep-test', title: 'SITREP v3' }),
			ACTOR,
		);
	});

	it('R11: a retraction tells the form subscribers', async () => {
		const removeFormById = jest.fn();
		mockForm(FORM, ROOM, { removeFormById });
		const { forms, server } = setup();

		await expect(forms.retract(FORM._id)).resolves.toBe(true);
		expect(removeFormById).toHaveBeenCalledWith(FORM._id);
		expect(server.notifyFormDeleted).toHaveBeenCalledWith({ name: NAME, subscribers: ['bob@peer.tld/phone', 'eve@blocked.tld'] });
	});
});

describe('who sees a form (fmn-spiral-6 pubsub-forms R10)', () => {
	it('R10: lists a form to a domain federation allows, under its node name and version', async () => {
		mockForm();
		const { forms } = setup();

		const listed = await forms.listForms({ requesterJid: 'bob@peer.tld/phone' });

		expect(listed).toEqual([
			expect.objectContaining({
				name: NAME,
				version: '2',
				template: expect.objectContaining({ formType: 'https://rc.tld/xmpp/forms/sitrep-test' }),
			}),
		]);
	});

	it('R10: hides every form from a domain federation does not allow', async () => {
		mockForm();
		const { forms } = setup();

		await expect(forms.listForms({ requesterJid: 'eve@blocked.tld' })).resolves.toEqual([]);
	});

	it('R10: while labels are on, hides every form from a domain without a clearance', async () => {
		mockForm();
		const { forms } = setup({ securityLabelsOn: () => true, hasClearance: jest.fn(async () => false) });

		await expect(forms.findForm({ name: NAME, requesterJid: 'bob@peer.tld' })).resolves.toBeUndefined();
	});

	it('R10: shows a form of a room with attributes only to a user its server clearance admits, never to a bare domain', async () => {
		mockForm({ ...FORM, rid: LABELLED_ROOM._id }, LABELLED_ROOM);
		const admittedByClearance = jest.fn(async (_room: unknown, jid: string) => jid === 'bob@peer.tld');
		const { forms } = setup({ securityLabelsOn: () => true, admittedByClearance });

		await expect(forms.findForm({ name: NAME, requesterJid: 'bob@peer.tld/phone' })).resolves.toBeDefined();
		await expect(forms.findForm({ name: NAME, requesterJid: 'carol@peer.tld' })).resolves.toBeUndefined();
		await expect(forms.findForm({ name: NAME, requesterJid: 'peer.tld' })).resolves.toBeUndefined();
		expect(admittedByClearance).toHaveBeenCalledTimes(2);
	});

	it('R2: knows no form under another domain', async () => {
		mockForm();
		const { forms } = setup();

		await expect(forms.findForm({ name: 'peer.tld/sitrep-test', requesterJid: 'bob@peer.tld' })).resolves.toBeUndefined();
	});
});

describe('completed forms from other servers (fmn-spiral-6 pubsub-forms R6 to R8)', () => {
	it('R7: stores a completed form in its room as its remote author, then notifies the subscribers federation allows', async () => {
		mockForm();
		const { forms, deps, server } = setup();

		const outcome = await forms.publishForm({ name: NAME, requesterJid: 'bob@peer.tld/phone', fields: VALID_FIELDS, securityLabels: [] });

		expect(outcome).toEqual({ ok: true, id: 'm1' });
		expect(deps.remoteUser).toHaveBeenCalledWith('bob@peer.tld/phone');
		const [author, message, room] = sendMessageWithValidation.mock.calls[0];
		expect(author).toEqual({ _id: 'remote', username: 'bob@peer.tld/phone' });
		expect(room).toEqual(ROOM);
		expect(message).toMatchObject({
			rid: ROOM._id,
			msg: '',
			xmppForm: { formId: FORM._id, slug: 'sitrep-test', version: 2, fields: VALID_FIELDS },
			attachments: [expect.objectContaining({ title: 'SITREP (test)' })],
		});
		expect(server.notifyFormItem).toHaveBeenCalledWith(expect.objectContaining({ name: NAME, subscribers: ['bob@peer.tld/phone'] }));
	});

	it('R6: refuses a completed form from a bare domain', async () => {
		mockForm();
		const { forms } = setup();

		await expect(forms.publishForm({ name: NAME, requesterJid: 'peer.tld', fields: VALID_FIELDS, securityLabels: [] })).resolves.toEqual({
			ok: false,
			condition: 'forbidden',
		});
		expect(sendMessageWithValidation).not.toHaveBeenCalled();
	});

	it('R6: while labels are on, stores the completed form under the label the room decided, or not at all', async () => {
		mockForm();
		const label = stanza(`<securitylabel xmlns='urn:xmpp:sec-label:0'/>`);
		const securityLabel = { policyId: 'p', classification: 'secret' };
		const decideLabel = jest
			.fn()
			.mockResolvedValueOnce({ accept: true, label: securityLabel })
			.mockResolvedValueOnce({ accept: false, condition: 'policy-violation' });
		const { forms } = setup({ securityLabelsOn: () => true, decideLabel });
		encodeXmppLabel.mockResolvedValue(`<securitylabel xmlns='urn:xmpp:sec-label:0'/>`);
		permittedXmppPeers.mockResolvedValue(['peer.tld']);

		await forms.publishForm({ name: NAME, requesterJid: 'bob@peer.tld', fields: VALID_FIELDS, securityLabels: [label] });
		const refused = await forms.publishForm({ name: NAME, requesterJid: 'bob@peer.tld', fields: VALID_FIELDS, securityLabels: [label] });

		expect(decideLabel).toHaveBeenCalledWith(ROOM._id, 'peer.tld', [label]);
		expect(sendMessageWithValidation).toHaveBeenCalledTimes(1);
		expect(sendMessageWithValidation.mock.calls[0][1]).toMatchObject({ securityLabel });
		expect(refused).toEqual({ ok: false, condition: 'policy-violation' });
	});

	it('R6: a refusal as the completed form is stored is a policy violation', async () => {
		mockForm();
		sendMessageWithValidation.mockRejectedValue({ errorType: 'Meteor.Error', error: 'error-label-refused' });
		const { forms } = setup();

		await expect(
			forms.publishForm({ name: NAME, requesterJid: 'bob@peer.tld', fields: VALID_FIELDS, securityLabels: [] }),
		).resolves.toEqual({
			ok: false,
			condition: 'policy-violation',
		});
	});

	it('R8: leaves out of a retrieval the completed forms the requester domain is not cleared for', async () => {
		mockForm();
		const items = [
			{ _id: 'open', xmppForm: { formId: FORM._id, slug: 'sitrep-test', fields: VALID_FIELDS } },
			{ _id: 'secret', xmppForm: { formId: FORM._id, slug: 'sitrep-test', fields: VALID_FIELDS }, securityLabel: { policyId: 'p' } },
		];
		mockModel('Messages', { findXmppFormItemsPage: jest.fn(() => cursor(items)) });
		encodeXmppLabel.mockResolvedValue(`<securitylabel xmlns='urn:xmpp:sec-label:0'/>`);
		permittedXmppPeers.mockResolvedValue([]);
		const { forms } = setup({ securityLabelsOn: () => true });

		const page = await forms.formItems({ name: NAME, requesterJid: 'bob@peer.tld', max: 20 });

		expect(page).toEqual({ items: [expect.objectContaining({ id: 'open' })], complete: true });
	});

	it('R8: withholds a labelled completed form whose label cannot be written', async () => {
		mockForm();
		const items = [
			{ _id: 'secret', xmppForm: { formId: FORM._id, slug: 'sitrep-test', fields: VALID_FIELDS }, securityLabel: { policyId: 'p' } },
		];
		mockModel('Messages', { findXmppFormItemsByIds: jest.fn(() => cursor(items)) });
		encodeXmppLabel.mockRejectedValue(new Error('no mapping'));
		const { forms } = setup({ securityLabelsOn: () => true });

		await expect(forms.formItems({ name: NAME, requesterJid: 'bob@peer.tld', ids: ['secret'], max: 20 })).resolves.toEqual({
			items: [],
			complete: true,
		});
	});

	it('R4: a page after an item of another form is empty', async () => {
		mockForm();
		mockModel('Messages', {
			findOneById: jest.fn().mockResolvedValue({ _id: 'x', xmppForm: { formId: 'other' } }),
			findXmppFormItemsPage: jest.fn(),
		});
		const { forms } = setup();

		await expect(forms.formItems({ name: NAME, requesterJid: 'bob@peer.tld', before: 'x', max: 20 })).resolves.toEqual({
			items: [],
			complete: true,
		});
	});
});

describe('subscriptions (fmn-spiral-6 pubsub-forms R4)', () => {
	it('R4: a subscription held already keeps its id', async () => {
		const addSubscriptionById = jest.fn();
		mockForm(FORM, ROOM, { addSubscriptionById });
		const { forms } = setup();

		await expect(forms.subscribe({ name: NAME, requesterJid: 'bob@peer.tld/phone', jid: 'bob@peer.tld/phone' })).resolves.toEqual({
			ok: true,
			subid: 's1',
		});
		expect(addSubscriptionById).not.toHaveBeenCalled();
	});

	it('R4: a form holds at most its limit of subscriptions', async () => {
		const addSubscriptionById = jest.fn().mockResolvedValue({ modifiedCount: 0 });
		mockForm(FORM, ROOM, { addSubscriptionById });
		const { forms } = setup();

		await expect(forms.subscribe({ name: NAME, requesterJid: 'carol@other.tld', jid: 'carol@other.tld' })).resolves.toEqual({
			ok: false,
			reason: 'limit',
		});
		expect(addSubscriptionById).toHaveBeenCalledWith(
			FORM._id,
			expect.objectContaining({ bareJid: 'carol@other.tld' }),
			FORM_SUBSCRIPTIONS_MAX,
		);
	});

	it('R4: lists the subscriptions the requester bare JID holds', async () => {
		mockForm(FORM, ROOM, { findBySubscriberBareJid: jest.fn(() => cursor([FORM])) });
		const { forms } = setup();

		await expect(forms.subscriptions({ requesterJid: 'bob@peer.tld/laptop' })).resolves.toEqual([
			{ name: NAME, jid: 'bob@peer.tld/phone', subid: 's1' },
		]);
	});
});

describe('completed forms from the room (fmn-spiral-6 pubsub-forms R9)', () => {
	const values = { unit: ['1-BN'], dtg: ['2026-12-07T10:00:00Z'], location: ['Grid 123'], status: ['green'] };

	it('R9: stores a valid form as the user, with the label the user chose', async () => {
		mockForm();
		mockModel('Users', { findOneById: jest.fn().mockResolvedValue({ _id: 'u1', username: 'alice' }) });
		const securityLabel = { policyId: 'p', classification: 'restricted' };
		const { forms } = setup();

		await expect(forms.submitFromRoom('u1', FORM._id, values, securityLabel as never)).resolves.toEqual({ ok: true, mid: 'm1' });
		expect(sendMessageWithValidation.mock.calls[0][1]).toMatchObject({ securityLabel, xmppForm: { fields: VALID_FIELDS } });
	});

	it('R9: refuses a form that breaks its rules, naming the reason', async () => {
		mockForm();
		mockModel('Users', { findOneById: jest.fn().mockResolvedValue({ _id: 'u1', username: 'alice' }) });
		const { forms } = setup();

		await expect(forms.submitFromRoom('u1', FORM._id, { ...values, status: ['purple'] })).resolves.toEqual({
			ok: false,
			reason: 'invalid-form',
			detail: 'status is not an option',
		});
	});

	it('R9: a label the room refuses refuses the form', async () => {
		mockForm();
		mockModel('Users', { findOneById: jest.fn().mockResolvedValue({ _id: 'u1', username: 'alice' }) });
		sendMessageWithValidation.mockRejectedValue({ errorType: 'Meteor.Error', error: 'error-security-label-above-clearance' });
		const { forms } = setup();

		await expect(forms.submitFromRoom('u1', FORM._id, values)).resolves.toEqual({
			ok: false,
			reason: 'refused',
			detail: 'error-security-label-above-clearance',
		});
	});
});

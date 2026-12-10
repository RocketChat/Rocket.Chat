import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { MucRoom } from './MucRoom';
import { MucService } from './MucService';
import { NS_MUC_REGISTER, NS_REGISTER, parseRegisterQuery } from './register';
import type { MucRegistrationOutcome } from './register';
import { resolveConfig } from '../config';
import type { Logger } from '../logger';

const p = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const ROOM = 'team@conference.rc.tld';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const errorOf = (stanza: Element | undefined) => stanza?.getChild('error')?.getChildElements()[0]?.name;

const getForm = () => p(`<iq type='get' id='r1' from='frank@else.tld/pc' to='${ROOM}'><query xmlns='${NS_REGISTER}'/></iq>`);

const submit = (fields: Record<string, string>, formType: string = NS_MUC_REGISTER, type = 'submit') =>
	p(
		`<iq type='set' id='r2' from='frank@else.tld/pc' to='${ROOM}'><query xmlns='${NS_REGISTER}'><x xmlns='jabber:x:data' type='${type}'><field var='FORM_TYPE'><value>${formType}</value></field>${Object.entries(
			fields,
		)
			.map(([name, value]) => `<field var='${name}'><value>${value}</value></field>`)
			.join('')}</x></query></iq>`,
	);

const roomWith = (outcome: MucRegistrationOutcome) => {
	const requestMembership = jest.fn(async () => outcome);
	const room = new MucRoom({ roomJid: ROOM, send: () => undefined, emit: () => undefined, requestMembership });
	return { room, requestMembership };
};

describe('membership requests (fmn-spiral-6 managed-rooms R12)', () => {
	it('reads the nickname and the other fields a user fills in, and needs the nickname', () => {
		expect(
			parseRegisterQuery(
				submit({ 'muc#register_roomnick': 'frank', 'muc#register_first': 'Frank', 'muc#register_email': 'f@else.tld', 'other': 'x' }),
			),
		).toEqual({ kind: 'submit', registration: { nick: 'frank', firstName: 'Frank', email: 'f@else.tld' } });
		expect(parseRegisterQuery(submit({ 'muc#register_first': 'Frank' }))).toMatchObject({ condition: 'bad-request' });
		expect(parseRegisterQuery(submit({ 'muc#register_roomnick': 'frank' }, 'urn:other'))).toMatchObject({ condition: 'bad-request' });
		expect(parseRegisterQuery(submit({}, NS_MUC_REGISTER, 'cancel'))).toEqual({ kind: 'cancel' });
	});

	it('sends the muc#register form to a user who may ask (§7.10, Example 70)', async () => {
		const { room, requestMembership } = roomWith({ ok: true });

		const reply = await room.answerRegisterQuery(getForm());

		expect(requestMembership).toHaveBeenCalledWith({ roomId: 'team', requesterJid: 'frank@else.tld/pc' });
		const form = reply.getChild('query', NS_REGISTER)?.getChild('x', 'jabber:x:data');
		expect(form?.getChildren('field').map((field) => field.attrs.var)).toEqual(
			expect.arrayContaining(['FORM_TYPE', 'muc#register_roomnick', 'muc#register_first', 'muc#register_last']),
		);
		expect(
			form
				?.getChildren('field')
				.find((field) => field.attrs.var === 'muc#register_roomnick')
				?.getChild('required'),
		).toBeDefined();
	});

	it('tells a member asking for the form that they are registered already (§7.10, Example 69)', async () => {
		const { room } = roomWith({ ok: false, condition: 'conflict' });

		const reply = await room.answerRegisterQuery(getForm());

		expect(reply.attrs.type).toBe('result');
		expect(reply.getChild('query', NS_REGISTER)?.getChild('registered')).toBeDefined();
	});

	it('hands a submitted form to the owners and tells the user it was received (§7.10, Example 75)', async () => {
		const { room, requestMembership } = roomWith({ ok: true });

		const reply = await room.answerRegisterQuery(submit({ 'muc#register_roomnick': 'frank' }));

		expect(reply.attrs.type).toBe('result');
		expect(reply.children).toHaveLength(0);
		expect(requestMembership).toHaveBeenCalledWith({ roomId: 'team', requesterJid: 'frank@else.tld/pc', registration: { nick: 'frank' } });
	});

	it('answers a member with conflict, an open room with not-allowed, and a malformed form with bad-request', async () => {
		expect(
			errorOf(await roomWith({ ok: false, condition: 'conflict' }).room.answerRegisterQuery(submit({ 'muc#register_roomnick': 'f' }))),
		).toBe('conflict');
		expect(errorOf(await roomWith({ ok: false, condition: 'not-allowed' }).room.answerRegisterQuery(getForm()))).toBe('not-allowed');

		const { room, requestMembership } = roomWith({ ok: true });
		expect(errorOf(await room.answerRegisterQuery(submit({})))).toBe('bad-request');
		expect(requestMembership).not.toHaveBeenCalled();
	});

	it('answers no membership request unless room administration is on (§7.10, Example 73)', async () => {
		const service = (roomAdministration: boolean) => {
			const muc = new MucService({
				config: resolveConfig({
					domain: 'rc.tld',
					requireTls: false,
					logger: silentLogger,
					roomAdministration,
					delegates: { requestMembership: async () => ({ ok: true }) },
				}),
				events: { emit: () => undefined } as never,
				logger: silentLogger,
				send: () => undefined,
			});
			muc.createRoom({ roomId: 'team', public: false });
			return muc;
		};

		expect(errorOf(await service(false).answerRegisterQuery(getForm()))).toBe('service-unavailable');
		expect((await service(true).answerRegisterQuery(getForm()))?.attrs.type).toBe('result');
	});

	it('lets a member give up a membership while room administration is off (managed-rooms R16)', async () => {
		const cancelMembership = jest.fn(async (): Promise<MucRegistrationOutcome> => ({ ok: true }));
		const muc = new MucService({
			config: resolveConfig({
				domain: 'rc.tld',
				requireTls: false,
				logger: silentLogger,
				roomAdministration: false,
				delegates: { requestMembership: async () => ({ ok: true }), cancelMembership },
			}),
			events: { emit: () => undefined } as never,
			logger: silentLogger,
			send: () => undefined,
		});
		muc.createRoom({ roomId: 'team', public: true });
		const remove = p(`<iq type='set' id='r4' from='frank@else.tld/pc' to='${ROOM}'><query xmlns='${NS_REGISTER}'><remove/></query></iq>`);

		expect((await muc.answerRegisterQuery(remove))?.attrs.type).toBe('result');
		expect(cancelMembership).toHaveBeenCalledWith({ roomId: 'team', requesterJid: 'frank@else.tld/pc' });
	});

	it('ends a membership the user gives up, and answers what the service refuses (XEP-0077 §3.2, managed-rooms R16)', async () => {
		const remove = p(`<iq type='set' id='r3' from='frank@else.tld/pc' to='${ROOM}'><query xmlns='${NS_REGISTER}'><remove/></query></iq>`);
		expect(parseRegisterQuery(remove)).toEqual({ kind: 'remove' });

		const cancelMembership = jest.fn(async (): Promise<MucRegistrationOutcome> => ({ ok: true }));
		const room = new MucRoom({
			roomJid: ROOM,
			send: () => undefined,
			emit: () => undefined,
			requestMembership: jest.fn(),
			cancelMembership,
		});
		const reply = await room.answerRegisterQuery(remove);
		expect(reply.attrs.type).toBe('result');
		expect(cancelMembership).toHaveBeenCalledWith({ roomId: 'team', requesterJid: 'frank@else.tld/pc' });

		cancelMembership.mockResolvedValueOnce({ ok: false, condition: 'not-allowed' });
		expect(errorOf(await room.answerRegisterQuery(remove))).toBe('not-allowed');

		expect(errorOf(await roomWith({ ok: true }).room.answerRegisterQuery(remove))).toBe('service-unavailable');
	});
});

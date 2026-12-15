import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { REJOIN_ANSWER_WAIT_MS, RemoteMucSession, SELF_PING_AFTER_SILENCE_MS } from './RemoteMucSession';
import type { RemoteMucSessionDeps } from './RemoteMucSession';
import { IqErrorResponse, IqTimeoutError } from '../iq/IqTracker';

const NS_MUC = 'http://jabber.org/protocol/muc';
const NS_CORRECT = 'urn:xmpp:message-correct:0';

const LABEL = "<securitylabel xmlns='urn:xmpp:sec-label:0'><label><x xmlns='urn:example'/></label></securitylabel>";

const p = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const createSession = (overrides: Partial<RemoteMucSessionDeps> = {}): { session: RemoteMucSession; sent: Element[] } => {
	const sent: Element[] = [];
	const session = new RemoteMucSession({
		roomJid: 'team@conference.remote.tld',
		localBareJid: 'alice@rc.tld',
		nick: 'alice',
		send: async (stanza) => {
			sent.push(stanza);
		},
		onJoined: () => undefined,
		onJoinFailed: () => undefined,
		onOccupantJoined: () => undefined,
		onOccupantLeft: () => undefined,
		onMessage: () => undefined,
		...overrides,
	});
	return { session, sent };
};

const joinStanza = async (maxHistoryStanzas?: number): Promise<Element> => {
	const { session, sent } = createSession({ maxHistoryStanzas });
	await session.join();
	return sent[0];
};

describe('RemoteMucSession', () => {
	it('leaves discussion history to the room default when no cap is given', async () => {
		const presence = await joinStanza();

		expect(presence.attrs.to).toBe('team@conference.remote.tld/alice');
		expect(presence.getChild('x', NS_MUC)?.getChild('history')).toBeUndefined();
	});

	it('asks the room to cap the discussion history it replays on join', async () => {
		const presence = await joinStanza(0);

		expect(presence.getChild('x', NS_MUC)?.getChild('history')?.attrs.maxstanzas).toBe('0');
	});

	it('gives the room password with each join, and none when there is none (fmn-spiral-6 remote-rooms R10, R11)', async () => {
		const { session, sent } = createSession({ password: '1234' });
		await session.join();
		await session.join();

		expect(sent.map((presence) => presence.getChild('x', NS_MUC)?.getChildText('password'))).toEqual(['1234', '1234']);
		expect((await joinStanza()).getChild('x', NS_MUC)?.getChild('password')).toBeUndefined();
	});

	it('sends a correction with the id of the message it replaces', async () => {
		const { session, sent } = createSession();

		await session.sendMessage({ body: 'hi, fixed', id: 'm2', replaceId: 'm1' });

		expect(sent[0].attrs).toMatchObject({ to: 'team@conference.remote.tld', type: 'groupchat', id: 'm2' });
		expect(sent[0].getChild('replace', NS_CORRECT)?.attrs.id).toBe('m1');
	});

	it('sends a retraction naming the message, with a fallback for clients without it (fmn-spiral-6 message-retraction R2)', async () => {
		const { session, sent } = createSession();

		await session.sendMessage({ body: 'fallback', id: 'r1', retractId: 'stanza-1' });

		expect(sent[0].getChild('retract', 'urn:xmpp:message-retract:1')?.attrs.id).toBe('stanza-1');
		expect(sent[0].getChild('fallback', 'urn:xmpp:fallback:0')?.attrs.for).toBe('urn:xmpp:message-retract:1');
		expect(sent[0].getChildText('body')).toBe('fallback');
	});

	it('reports a received retraction, and the archive id the room gave our own message (fmn-spiral-6 message-retraction R2, R3)', () => {
		const onMessage = jest.fn();
		const onOwnMessageArchived = jest.fn();
		const { session } = createSession({ onMessage, onOwnMessageArchived });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='r1'><retract xmlns='urn:xmpp:message-retract:1' id='s9'/></message>",
			),
		);
		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/alice' type='groupchat' id='m1'><body>mine</body><stanza-id xmlns='urn:xmpp:sid:0' id='s10' by='team@conference.remote.tld'/></message>",
			),
		);

		expect(onMessage).toHaveBeenCalledTimes(1);
		expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({ fromNick: 'bob', retractId: 's9' }));
		expect(onOwnMessageArchived).toHaveBeenCalledWith({ id: 'm1', stanzaId: 's10' });
	});

	it('reports the message a received correction replaces', () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m2'><body>fixed</body><replace id='m1' xmlns='urn:xmpp:message-correct:0'/></message>",
			),
		);

		expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({ fromNick: 'bob', body: 'fixed', senderId: 'm2', replaceId: 'm1' }));
	});

	it('reports the id attribute a correction references and the XEP-0421 occupant id, whatever id the room assigned (message-corrections R4)', () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m1'><body>hi</body><origin-id xmlns='urn:xmpp:sid:0' id='o1'/><stanza-id xmlns='urn:xmpp:sid:0' id='room-id' by='team@conference.remote.tld'/><occupant-id xmlns='urn:xmpp:occupant-id:0' id='occ-bob'/></message>",
			),
		);

		expect(onMessage).toHaveBeenCalledWith(
			expect.objectContaining({ id: 'room-id', originId: 'o1', senderId: 'm1', occupantId: 'occ-bob' }),
		);
	});

	it('reports the id the sender gave a message alongside the one the room assigned (message-deduplication R2, R3)', () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='rc-msg-id'><body>hi</body><stanza-id xmlns='urn:xmpp:sid:0' id='room-id' by='team@conference.remote.tld'/></message>",
			),
		);

		expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({ id: 'room-id', originId: 'rc-msg-id' }));
	});

	describe('real JIDs of occupants (remote-muc R6)', () => {
		const occupantPresence = (nick: string, item: string, type?: string): Element =>
			p(
				`<presence from='team@conference.remote.tld/${nick}'${type ? ` type='${type}'` : ''}><x xmlns='http://jabber.org/protocol/muc#user'><item ${item} affiliation='member' role='participant'/></x></presence>`,
			);

		it('knows the real JID a non-anonymous room discloses for a nick', () => {
			const { session } = createSession();

			session.handlePresence(occupantPresence('bob', "jid='bob@remote.tld/phone'"));

			expect(session.realJidOf('bob')).toBe('bob@remote.tld/phone');
		});

		it('knows no real JID when a semi-anonymous room hides it', () => {
			const { session } = createSession();

			session.handlePresence(occupantPresence('bob', ''));

			expect(session.realJidOf('bob')).toBeUndefined();
		});

		it('forgets the real JID once the occupant leaves, so a later holder of the nick is not taken for them', () => {
			const { session } = createSession();

			session.handlePresence(occupantPresence('bob', "jid='bob@remote.tld/phone'"));
			session.handlePresence(occupantPresence('bob', "jid='bob@remote.tld/phone'", 'unavailable'));

			expect(session.realJidOf('bob')).toBeUndefined();
		});
	});

	it('takes as the room id only a stanza-id the room stamped, whatever an occupant added (message-deduplication R2)', () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m1'><body>hi</body><stanza-id xmlns='urn:xmpp:sid:0' id='forged' by='bob@remote.tld'/><stanza-id xmlns='urn:xmpp:sid:0' id='room-id' by='Team@Conference.Remote.TLD'/></message>",
			),
		);
		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m2'><body>hi</body><stanza-id xmlns='urn:xmpp:sid:0' id='forged' by='bob@remote.tld'/></message>",
			),
		);

		expect(onMessage.mock.calls.map(([message]) => message.id)).toEqual(['room-id', undefined]);
	});

	it("ignores a stanza-id naming an occupant's address in the room (message-deduplication R2)", () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m1'><body>hi</body><stanza-id xmlns='urn:xmpp:sid:0' id='forged' by='team@conference.remote.tld/bob'/><stanza-id xmlns='urn:xmpp:sid:0' id='room-id' by='team@conference.remote.tld'/></message>",
			),
		);
		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m2'><body>hi</body><stanza-id xmlns='urn:xmpp:sid:0' id='forged' by='team@conference.remote.tld/bob'/></message>",
			),
		);

		expect(onMessage.mock.calls.map(([message]) => message.id)).toEqual(['room-id', undefined]);
	});

	// Known defect: ../../docs/specs/message-deduplication.md#d4-a-room-without-xep-0359-passes-an-occupants-stanza-id-on
	it.skip('takes no room stanza-id from a room that has not advertised XEP-0359 (message-deduplication D4)', () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m1'><body>hi</body><stanza-id xmlns='urn:xmpp:sid:0' id='chosen-by-bob' by='team@conference.remote.tld'/></message>",
			),
		);

		expect(onMessage.mock.calls.map(([message]) => message.id)).toEqual([undefined]);
	});

	it('skips a room stanza-id without an id for a later one that has it (message-deduplication R2)', () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='m1'><body>hi</body><stanza-id xmlns='urn:xmpp:sid:0' by='team@conference.remote.tld'/><stanza-id xmlns='urn:xmpp:sid:0' id='' by='team@conference.remote.tld'/><stanza-id xmlns='urn:xmpp:sid:0' id='room-id' by='team@conference.remote.tld'/></message>",
			),
		);

		expect(onMessage.mock.calls.map(([message]) => message.id)).toEqual(['room-id']);
	});

	it('prefers the XEP-0359 origin id over the stanza id as the sender id', () => {
		const onMessage = jest.fn();
		const { session } = createSession({ onMessage });

		session.handleMessage(
			p(
				"<message from='team@conference.remote.tld/bob' type='groupchat' id='client-id'><body>hi</body><origin-id xmlns='urn:xmpp:sid:0' id='origin'/></message>",
			),
		);

		expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({ id: undefined, senderId: 'client-id', originId: 'origin' }));
	});

	describe('finding out it left the room (fmn-spiral-6 room-rejoin)', () => {
		const SELF_PRESENCE =
			"<presence from='team@conference.remote.tld/alice'><x xmlns='http://jabber.org/protocol/muc#user'><item affiliation='member' role='participant'/><status code='110'/></x></presence>";
		const REFUSED =
			"<message from='team@conference.remote.tld' type='error' id='m1'><error type='modify'><not-acceptable xmlns='urn:ietf:params:xml:ns:xmpp-stanzas'/></error></message>";
		const selfUnavailable = (...codes: number[]) =>
			p(
				`<presence from='team@conference.remote.tld/alice' type='unavailable'><x xmlns='http://jabber.org/protocol/muc#user'><item affiliation='member' role='none'/>${[110, ...codes].map((code) => `<status code='${code}'/>`).join('')}</x></presence>`,
			);
		const joinError = (condition: string) =>
			p(
				`<presence from='team@conference.remote.tld/alice' type='error'><error type='cancel'><${condition} xmlns='urn:ietf:params:xml:ns:xmpp-stanzas'/></error></presence>`,
			);
		const joinsIn = (sent: Element[]) => sent.filter((stanza) => stanza.name === 'presence' && stanza.getChild('x', NS_MUC)).length;
		const settle = async () => {
			for (let i = 0; i < 5; i++) {
				await Promise.resolve();
			}
		};

		const joined = async (overrides: Partial<RemoteMucSessionDeps> = {}) => {
			const created = createSession(overrides);
			await created.session.join();
			created.session.handlePresence(p(SELF_PRESENCE));
			return created;
		};

		beforeEach(() => {
			jest.useFakeTimers();
			jest.spyOn(Math, 'random').mockReturnValue(0.5);
		});

		afterEach(() => {
			jest.useRealTimers();
			jest.restoreAllMocks();
		});

		it('joins again when the room answers its message with not-acceptable (R3, R5)', async () => {
			const onLost = jest.fn();
			const onMessageRefused = jest.fn();
			const { session, sent } = await joined({ onLost, onMessageRefused, password: '1234', maxHistoryStanzas: 5 });
			await session.sendMessage({ body: 'anyone?', id: 'm1' });

			session.handleMessageError(p(REFUSED));
			await settle();

			const joins = sent.filter((stanza) => stanza.name === 'presence' && stanza.getChild('x', NS_MUC));
			expect(joins.map((presence) => presence.attrs.to)).toEqual(['team@conference.remote.tld/alice', 'team@conference.remote.tld/alice']);
			expect(joins[1].getChild('x', NS_MUC)?.getChildText('password')).toBe('1234');
			expect(joins[1].getChild('x', NS_MUC)?.getChild('history')?.attrs.maxstanzas).toBe('5');
			expect(onMessageRefused).toHaveBeenCalledWith('m1');
			expect(onLost).toHaveBeenCalledWith({ cause: 'message-refused', messageId: 'm1' });
			expect(session.state).toBe('joining');
		});

		it('reports the rejoin as a join once the room accepts it (R5)', async () => {
			const onJoined = jest.fn();
			const { session } = await joined({ onJoined });

			session.handleMessageError(p(REFUSED));
			await settle();
			session.handlePresence(p(SELF_PRESENCE));

			expect(session.state).toBe('joined');
			expect(onJoined).toHaveBeenCalledTimes(2);
		});

		it('ignores errors other than not-acceptable, and errors from another occupant (R3)', async () => {
			const onLost = jest.fn();
			const { session } = await joined({ onLost });

			session.handleMessageError(
				p(
					"<message from='team@conference.remote.tld' type='error' id='m1'><error type='auth'><forbidden xmlns='urn:ietf:params:xml:ns:xmpp-stanzas'/></error></message>",
				),
			);
			session.handleMessageError(
				p(
					"<message from='team@conference.remote.tld/bob' type='error' id='m1'><error type='modify'><not-acceptable xmlns='urn:ietf:params:xml:ns:xmpp-stanzas'/></error></message>",
				),
			);
			await settle();

			expect(onLost).not.toHaveBeenCalled();
			expect(session.state).toBe('joined');
		});

		it('joins again when the room shuts down or removes it for a technical error (R3)', async () => {
			for (const codes of [[332], [307, 333]]) {
				const { session, sent } = await joined();
				session.handlePresence(selfUnavailable(...codes));
				await settle();
				expect(joinsIn(sent)).toBe(2);
			}
		});

		it('does not join again after a kick, a ban or a nick change (R3)', async () => {
			for (const codes of [[307], [301], [303]]) {
				const { session, sent } = await joined();
				session.handlePresence(selfUnavailable(...codes));
				await settle();
				expect(joinsIn(sent)).toBe(1);
			}
		});

		it('self-pings after 15 minutes without a stanza from the room, and joins again when the room says it is not an occupant (R3, R4)', async () => {
			const requestIq = jest.fn(async (iq: Element): Promise<Element> => {
				throw new IqErrorResponse('not-acceptable', iq);
			});
			const onLost = jest.fn();
			const { sent } = await joined({ requestIq, onLost });

			jest.advanceTimersByTime(SELF_PING_AFTER_SILENCE_MS - 1);
			expect(requestIq).not.toHaveBeenCalled();
			jest.advanceTimersByTime(1);
			await settle();

			const [[ping]] = requestIq.mock.calls;
			expect(ping.attrs).toMatchObject({ type: 'get', from: 'alice@rc.tld/rocketchat', to: 'team@conference.remote.tld/alice' });
			expect(ping.getChild('ping', 'urn:xmpp:ping')).toBeDefined();
			expect(onLost).toHaveBeenCalledWith({ cause: 'self-ping', condition: 'not-acceptable' });
			expect(joinsIn(sent)).toBe(2);
		});

		it('counts the silence from the last stanza the room sent (R4)', async () => {
			const requestIq = jest.fn(async (iq: Element) => iq);
			const { session } = await joined({ requestIq });

			jest.advanceTimersByTime(SELF_PING_AFTER_SILENCE_MS - 1000);
			session.handleMessage(p("<message from='team@conference.remote.tld/bob' type='groupchat' id='b1'><body>still here</body></message>"));
			jest.advanceTimersByTime(SELF_PING_AFTER_SILENCE_MS - 1000);

			expect(requestIq).not.toHaveBeenCalled();
		});

		it('stays joined when the self-ping succeeds, is not supported, or cannot reach the room (R3)', async () => {
			const answers: Array<(iq: Element) => Promise<Element>> = [
				async (iq) => iq,
				async (iq) => Promise.reject(new IqErrorResponse('service-unavailable', iq)),
				async (iq) => Promise.reject(new IqErrorResponse('feature-not-implemented', iq)),
				async (iq) => Promise.reject(new IqErrorResponse('remote-server-timeout', iq)),
				async (iq) => Promise.reject(new IqErrorResponse('remote-server-not-found', iq)),
				async () => Promise.reject(new IqTimeoutError('team@conference.remote.tld/alice')),
				async () => Promise.reject(new Error('link down')),
			];
			for (const answer of answers) {
				const onLost = jest.fn();
				const { session, sent } = await joined({ requestIq: answer, onLost });
				await session.selfPing();
				expect(onLost).not.toHaveBeenCalled();
				expect(joinsIn(sent)).toBe(1);
				expect(session.state).toBe('joined');
			}
		});

		it('self-pings at once when the room domain connects (R4)', async () => {
			const requestIq = jest.fn(async (iq: Element) => iq);
			const { session } = await joined({ requestIq });

			await session.roomDomainConnected();

			expect(requestIq).toHaveBeenCalledTimes(1);
		});

		it('repeats a rejoin the room does not answer, and one it refuses for a passing reason (R5)', async () => {
			const { session, sent } = await joined();
			session.handleMessageError(p(REFUSED));
			await settle();
			expect(joinsIn(sent)).toBe(2);

			jest.advanceTimersByTime(REJOIN_ANSWER_WAIT_MS);
			await settle();
			expect(joinsIn(sent)).toBe(3);

			session.handlePresence(joinError('service-unavailable'));
			jest.advanceTimersByTime(5 * 60 * 1000);
			await settle();
			expect(joinsIn(sent)).toBe(4);
			expect(session.state).toBe('joining');
		});

		it('repeats a rejoin that could not be sent (R5)', async () => {
			let failSends = false;
			const sent: Element[] = [];
			const { session } = await joined({
				send: async (stanza) => {
					if (failSends) {
						throw new Error('link down');
					}
					sent.push(stanza);
				},
			});
			failSends = true;
			session.handleMessageError(p(REFUSED));
			await settle();
			expect(joinsIn(sent)).toBe(1);

			failSends = false;
			jest.advanceTimersByTime(5 * 60 * 1000);
			await settle();
			expect(joinsIn(sent)).toBe(2);
		});

		it('ends the session when the room refuses the rejoin for good (R5)', async () => {
			for (const condition of ['forbidden', 'registration-required', 'not-authorized', 'item-not-found', 'not-allowed']) {
				const onJoinFailed = jest.fn();
				const { session, sent } = await joined({ onJoinFailed });
				session.handleMessageError(p(REFUSED));
				await settle();

				session.handlePresence(joinError(condition));
				jest.advanceTimersByTime(10 * 60 * 1000);
				await settle();

				expect(onJoinFailed).toHaveBeenCalledWith(condition);
				expect(session.state).toBe('closed');
				expect(joinsIn(sent)).toBe(2);
			}
		});

		it('retries a start-up join until the room accepts it, as it retries a rejoin (R7)', async () => {
			let failSends = true;
			const sent: Element[] = [];
			const onJoined = jest.fn();
			const { session } = createSession({
				onJoined,
				send: async (stanza) => {
					if (failSends) {
						throw new Error('connect ECONNREFUSED');
					}
					sent.push(stanza);
				},
			});

			await session.joinUntilAccepted();
			expect(session.state).toBe('joining');

			failSends = false;
			jest.advanceTimersByTime(5 * 60 * 1000);
			await settle();
			expect(joinsIn(sent)).toBe(1);

			session.handlePresence(joinError('remote-server-not-found'));
			jest.advanceTimersByTime(5 * 60 * 1000);
			await settle();
			expect(joinsIn(sent)).toBe(2);

			session.handlePresence(p(SELF_PRESENCE));
			expect(session.state).toBe('joined');
			expect(onJoined).toHaveBeenCalledTimes(1);
		});

		it('sends a start-up join at once when the room domain connects (R4, R7)', async () => {
			let failSends = true;
			const sent: Element[] = [];
			const { session } = createSession({
				send: async (stanza) => {
					if (failSends) {
						throw new Error('connect ECONNREFUSED');
					}
					sent.push(stanza);
				},
			});
			await session.joinUntilAccepted();

			failSends = false;
			await session.roomDomainConnected();

			expect(joinsIn(sent)).toBe(1);
		});

		it('sends no second join when the room domain connects while a sent one awaits its answer (R4, R7)', async () => {
			const { session, sent } = createSession();
			await session.joinUntilAccepted();

			await session.roomDomainConnected();

			expect(joinsIn(sent)).toBe(1);
		});

		it('ends a start-up join the room refuses for good (R5, R7)', async () => {
			const onJoinFailed = jest.fn();
			const { session, sent } = createSession({ onJoinFailed });
			await session.joinUntilAccepted();

			session.handlePresence(joinError('forbidden'));
			jest.advanceTimersByTime(10 * 60 * 1000);
			await settle();

			expect(onJoinFailed).toHaveBeenCalledWith('forbidden');
			expect(joinsIn(sent)).toBe(1);
		});

		it('never retries a first join the room refuses (remote-muc R5)', async () => {
			const onJoinFailed = jest.fn();
			const { session, sent } = createSession({ onJoinFailed });
			await session.join();

			session.handlePresence(joinError('service-unavailable'));
			jest.advanceTimersByTime(10 * 60 * 1000);
			await settle();

			expect(onJoinFailed).toHaveBeenCalledWith('service-unavailable');
			expect(joinsIn(sent)).toBe(1);
		});

		it('stops joining again once the member leaves (R5)', async () => {
			const { session, sent } = await joined();
			session.handleMessageError(p(REFUSED));
			await settle();

			await session.leave();
			jest.advanceTimersByTime(10 * 60 * 1000);
			await settle();

			expect(joinsIn(sent)).toBe(2);
		});
	});

	describe('security labels (carriage only)', () => {
		it('sends a message to the room with the label it is given (security-labels R16)', async () => {
			const { session, sent } = createSession();
			await session.sendMessage({ body: 'hi', id: 'm1', securityLabel: p(LABEL) });
			expect(sent[0].getChild('securitylabel', 'urn:xmpp:sec-label:0')?.toString()).toBe(p(LABEL).toString());
		});

		it('reports the label of a message from the room (security-labels R17)', () => {
			const onMessage = jest.fn();
			const { session } = createSession({ onMessage });
			session.handleMessage(
				p(
					`<message from='team@conference.remote.tld/bob' to='alice@rc.tld/xmpp' type='groupchat' id='m1'><body>hi</body>${LABEL}</message>`,
				),
			);
			expect(onMessage.mock.calls[0][0].securityLabel?.toString()).toBe(p(LABEL).toString());
		});
	});
});

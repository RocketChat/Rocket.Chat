import type { ChatState } from '../xml/chatStates.js';
import { OutboundChatStates } from './OutboundChatStates.js';
import type { ChatStateTarget } from './OutboundChatStates.js';

const ALICE = 'alice@rc.example';
const BOB = 'bob@remote.example';
const CAROL = 'carol@remote.example';
const ROOM = 'general@conference.rc.example';

const toBob: ChatStateTarget = { kind: 'dm', userJid: ALICE, partnerJid: BOB };
const toCarol: ChatStateTarget = { kind: 'dm', userJid: ALICE, partnerJid: CAROL };
const inRoom: ChatStateTarget = { kind: 'room', memberJid: ALICE, roomJid: ROOM };

const typing = { typing: true };
const stopped = { typing: false };

const setup = (enabled = true) => {
	const sendPaused = jest.fn<void, [ChatStateTarget]>();
	const states = new OutboundChatStates({ enabled, sendPaused });
	return { states, sendPaused };
};

const replyFromBob = (states: OutboundChatStates, message: { hasBody: boolean; chatState?: ChatState }) =>
	states.receivedMessage({ from: `${BOB}/phone`, to: ALICE, ...message });

describe('OutboundChatStates', () => {
	beforeEach(() => {
		jest.useFakeTimers();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('sends composing once however many typing reports repeat it (R1)', () => {
		const { states } = setup();

		expect(states.reportActivity(toBob, typing)).toBe('composing');
		jest.advanceTimersByTime(5_000);
		expect(states.reportActivity(toBob, typing)).toBeUndefined();
		jest.advanceTimersByTime(5_000);
		expect(states.reportActivity(toBob, typing)).toBeUndefined();
	});

	it('sends paused when a report without typing follows composing (R16)', () => {
		const { states } = setup();

		expect(states.reportActivity(toBob, stopped)).toBeUndefined();
		expect(states.reportActivity(toBob, typing)).toBe('composing');
		expect(states.reportActivity(toBob, stopped)).toBe('paused');
		expect(states.sendingMessage(toBob)).toBe('active');
	});

	it("sends nothing for a stop that follows a message's active (R16)", () => {
		const { states } = setup();

		states.reportActivity(toBob, typing);
		expect(states.sendingMessage(toBob)).toBe('active');
		expect(states.reportActivity(toBob, stopped)).toBeUndefined();
	});

	it('sends no standalone state that is already the last one sent (R17)', () => {
		const { states } = setup();

		expect(states.reportActivity(toBob, typing)).toBe('composing');
		expect(states.reportActivity(toBob, stopped)).toBe('paused');
		expect(states.reportActivity(toBob, stopped)).toBeUndefined();

		// The last state is kept per partner, and per member and room.
		expect(states.reportActivity(toBob, typing)).toBe('composing');
		expect(states.reportActivity(toCarol, typing)).toBe('composing');
		expect(states.reportActivity(inRoom, typing)).toBe('composing');
		expect(states.reportActivity({ kind: 'room', memberJid: 'dave@rc.example', roomJid: ROOM }, typing)).toBe('composing');
		expect(states.reportActivity({ kind: 'room', memberJid: ALICE, roomJid: 'random@conference.rc.example' }, typing)).toBe('composing');
		expect(states.reportActivity(toBob, typing)).toBeUndefined();
		expect(states.reportActivity(inRoom, typing)).toBeUndefined();
	});

	it("records a member's last state in a hosted room with no remote occupant (R17)", () => {
		const { states } = setup();

		// The caller has no occupant to send this composing to; it is the last state sent all the same.
		expect(states.reportActivity(inRoom, typing)).toBe('composing');
		expect(states.reportActivity(inRoom, typing)).toBeUndefined();
		expect(states.reportActivity(inRoom, stopped)).toBe('paused');
	});

	it('sends paused 15 seconds after the last typing report (R18)', () => {
		for (const target of [toBob, inRoom]) {
			const { states, sendPaused } = setup();
			states.reportActivity(target, typing);
			jest.advanceTimersByTime(10_000);
			states.reportActivity(target, typing);
			jest.advanceTimersByTime(14_999);
			expect(sendPaused).not.toHaveBeenCalled();

			jest.advanceTimersByTime(1);
			expect(sendPaused).toHaveBeenCalledTimes(1);
			expect(sendPaused).toHaveBeenCalledWith(target);

			// The paused is the last state sent: a stop sends nothing more, and typing sends composing again.
			jest.advanceTimersByTime(60_000);
			expect(sendPaused).toHaveBeenCalledTimes(1);
			expect(states.reportActivity(target, stopped)).toBeUndefined();
			expect(states.reportActivity(target, typing)).toBe('composing');
		}
	});

	it('ends the wait without paused when another state goes out or R8 stops the partner (R18)', () => {
		const { states, sendPaused } = setup();

		states.reportActivity(toBob, typing);
		states.sendingMessage(toBob);
		states.reportActivity(toCarol, typing);
		states.reportActivity(toCarol, stopped);
		states.reportActivity(inRoom, typing);
		states.sendingMessage(inRoom);
		jest.advanceTimersByTime(30_000);
		expect(sendPaused).not.toHaveBeenCalled();

		states.reportActivity(toBob, typing);
		jest.advanceTimersByTime(5_000);
		replyFromBob(states, { hasBody: true });
		jest.advanceTimersByTime(30_000);
		expect(sendPaused).not.toHaveBeenCalled();
	});

	it('lets a wait begun before the setting was turned off send its paused (R18)', () => {
		const { states, sendPaused } = setup();

		states.reportActivity(toBob, typing);
		states.reportActivity(toCarol, typing);
		jest.advanceTimersByTime(5_000);
		states.setEnabled(false);
		jest.advanceTimersByTime(10_000);
		expect(sendPaused.mock.calls).toEqual([[toBob], [toCarol]]);

		// Turned back on before it ends, the wait still runs; a typing report sends composing and starts it again.
		sendPaused.mockClear();
		states.setEnabled(true);
		states.reportActivity(toBob, typing);
		states.reportActivity(toCarol, typing);
		jest.advanceTimersByTime(3_000);
		states.setEnabled(false);
		states.setEnabled(true);
		expect(states.reportActivity(toCarol, typing)).toBe('composing');
		jest.advanceTimersByTime(12_000);
		expect(sendPaused.mock.calls).toEqual([[toBob]]);
		jest.advanceTimersByTime(3_000);
		expect(sendPaused.mock.calls).toEqual([[toBob], [toCarol]]);
	});

	it('ends the wait of a member who leaves the room without paused, and composes again at their next typing (R17, R18)', () => {
		const { states, sendPaused } = setup();

		states.reportActivity(inRoom, typing);
		states.reportActivity(toBob, typing);
		states.memberLeft(inRoom);
		jest.advanceTimersByTime(15_000);
		expect(sendPaused.mock.calls).toEqual([[toBob]]);

		expect(states.reportActivity(inRoom, stopped)).toBeUndefined();
		expect(states.reportActivity(inRoom, typing)).toBe('composing');
	});

	it('cancels every wait when disposed (R18)', () => {
		const { states, sendPaused } = setup();

		states.reportActivity(toBob, typing);
		states.reportActivity(inRoom, typing);
		states.dispose();
		jest.advanceTimersByTime(30_000);
		expect(sendPaused).not.toHaveBeenCalled();
	});

	it('stops every chat state to a partner who replies without one, until they send one (R8)', () => {
		const { states, sendPaused } = setup();

		states.reportActivity(toBob, typing);
		states.reportActivity(toCarol, typing);
		replyFromBob(states, { hasBody: true });

		expect(states.reportActivity(toBob, typing)).toBeUndefined();
		expect(states.reportActivity(toBob, stopped)).toBeUndefined();
		expect(states.sendingMessage(toBob)).toBeUndefined();
		expect(states.reportActivity(toCarol, stopped)).toBe('paused');
		jest.advanceTimersByTime(30_000);
		expect(sendPaused).not.toHaveBeenCalled();

		// A chat state alone lifts the stop; the stop discarded the composing sent before it.
		replyFromBob(states, { hasBody: false, chatState: 'composing' });
		expect(states.reportActivity(toBob, typing)).toBe('composing');
		expect(states.sendingMessage(toBob)).toBe('active');

		// Stopped again, a message with a body that carries a chat state lifts it too, from any resource.
		replyFromBob(states, { hasBody: true });
		expect(states.sendingMessage(toBob)).toBeUndefined();
		states.receivedMessage({ from: `${BOB.toUpperCase()}/laptop`, to: ALICE, hasBody: true, chatState: 'active' });
		expect(states.sendingMessage(toBob)).toBe('active');
	});

	it('takes a message without a chat state for no reply when none was sent since the session began (R8)', () => {
		const { states } = setup();

		replyFromBob(states, { hasBody: true });
		expect(() => states.receivedMessage({ from: 'remote.example', to: ALICE, hasBody: true })).not.toThrow();
		expect(states.reportActivity(toBob, typing)).toBe('composing');
	});

	it('takes a message without a chat state for no reply when none was sent since the last stop (R8)', () => {
		const { states } = setup();

		states.sendingMessage(toBob);
		replyFromBob(states, { hasBody: true });
		replyFromBob(states, { hasBody: false, chatState: 'active' });

		replyFromBob(states, { hasBody: true });
		expect(states.sendingMessage(toBob)).toBe('active');
		replyFromBob(states, { hasBody: true });
		expect(states.sendingMessage(toBob)).toBeUndefined();
	});

	it('neither stops nor lifts on a message with neither a body nor a chat state (R8)', () => {
		const { states } = setup();

		states.reportActivity(toBob, typing);
		replyFromBob(states, { hasBody: false });
		expect(states.reportActivity(toBob, stopped)).toBe('paused');

		replyFromBob(states, { hasBody: true });
		replyFromBob(states, { hasBody: false });
		expect(states.reportActivity(toBob, typing)).toBeUndefined();
	});

	it('never stops a room target (R8)', () => {
		const { states } = setup();

		states.reportActivity(inRoom, typing);
		states.receivedMessage({ from: `${ROOM}/bob`, to: ALICE, hasBody: true });
		states.receivedMessage({ from: ROOM, to: `${ALICE}/rocketchat`, hasBody: true });
		expect(states.reportActivity(inRoom, stopped)).toBe('paused');
		expect(states.sendingMessage(inRoom)).toBe('active');
	});

	it('discards stops and last states when the setting changes, and renews nothing while it is off (R12)', () => {
		const { states, sendPaused } = setup();

		states.reportActivity(toBob, typing);
		states.reportActivity(inRoom, typing);
		states.sendingMessage(toCarol);
		states.receivedMessage({ from: CAROL, to: ALICE, hasBody: true });

		// Setting the value it already has is no change.
		states.setEnabled(true);
		expect(states.reportActivity(toBob, typing)).toBeUndefined();
		expect(states.sendingMessage(toCarol)).toBeUndefined();

		states.setEnabled(false);
		jest.advanceTimersByTime(10_000);
		expect(states.reportActivity(toBob, typing)).toBeUndefined();
		expect(states.reportActivity(inRoom, typing)).toBeUndefined();
		expect(states.reportActivity(toBob, stopped)).toBeUndefined();
		expect(states.sendingMessage(toBob)).toBeUndefined();
		expect(states.sendingMessage(inRoom)).toBeUndefined();
		jest.advanceTimersByTime(5_000);
		expect(sendPaused).toHaveBeenCalledTimes(2);
		expect(sendPaused).toHaveBeenCalledWith(toBob);
		expect(sendPaused).toHaveBeenCalledWith(inRoom);

		states.setEnabled(true);
		expect(states.reportActivity(toBob, typing)).toBe('composing');
		expect(states.reportActivity(inRoom, typing)).toBe('composing');
		expect(states.sendingMessage(toCarol)).toBe('active');
	});

	it('records no stop while chat states are off (R12)', () => {
		const { states, sendPaused } = setup();

		states.reportActivity(toBob, typing);
		states.setEnabled(false);
		replyFromBob(states, { hasBody: true });
		jest.advanceTimersByTime(15_000);
		expect(sendPaused).toHaveBeenCalledWith(toBob);

		// The paused went out while off; a reply after it still stops nothing.
		replyFromBob(states, { hasBody: true });
		states.setEnabled(true);
		expect(states.sendingMessage(toBob)).toBe('active');
	});
});

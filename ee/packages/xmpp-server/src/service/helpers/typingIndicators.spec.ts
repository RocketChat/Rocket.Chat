import type { ChatState } from '../../xml/chatStates.js';
import { TypingIndicators } from './typingIndicators.js';
import type { ChatStateConversation, TypingIndicatorKey, TypingIndicatorPlace, UserActivity } from './typingIndicators.js';

const BOB: TypingIndicatorKey = { room: 'alice@a.example', user: 'bob@b.example' };
const DAVE: TypingIndicatorKey = { room: 'team@conference.a.example', user: 'dave@b.example' };
const ALLY: TypingIndicatorKey = { room: 'team@conference.b.example', user: 'ally' };

const inDm: TypingIndicatorPlace = { roomId: 'dm', name: 'bob@b.example' };
const inHosted: TypingIndicatorPlace = { roomId: 'hosted', name: 'dave' };
const inRemote: TypingIndicatorPlace = { roomId: 'remote', name: 'ally' };

const setup = () => {
	const activity: UserActivity[] = [];
	const indicators = new TypingIndicators((sent) => activity.push(sent));
	const receive = (
		key: TypingIndicatorKey,
		chatState: ChatState | undefined,
		conversation: ChatStateConversation,
		resolve: () => Promise<TypingIndicatorPlace | undefined>,
	) => indicators.receive(key, chatState, { conversation, resolve });
	return { indicators, activity, receive };
};

/** A place that resolves only once the test settles it. */
const deferredPlace = () => {
	let settle!: (place: TypingIndicatorPlace) => void;
	const place = new Promise<TypingIndicatorPlace>((resolve) => {
		settle = resolve;
	});
	return { resolve: () => place, settle };
};

const typing = (place: TypingIndicatorPlace): UserActivity => ({ roomId: place.roomId, user: place.name, isTyping: true });
const stopped = (place: TypingIndicatorPlace): UserActivity => ({ roomId: place.roomId, user: place.name, isTyping: false });

describe('TypingIndicators', () => {
	beforeEach(() => {
		jest.useFakeTimers();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('keeps a partner shown as typing until 30 seconds pass without a new chat state (R3)', async () => {
		const { activity, receive } = setup();
		const resolve = jest.fn(async () => inDm);

		await receive(BOB, 'composing', 'dm', resolve);
		expect(activity).toEqual([typing(inDm)]);

		// Renewed before the client's own 15-second expiry
		jest.advanceTimersByTime(14_999);
		expect(activity).toEqual([typing(inDm), typing(inDm), typing(inDm)]);

		jest.advanceTimersByTime(5_001);
		await receive(BOB, 'composing', 'dm', resolve);
		jest.advanceTimersByTime(29_999);
		expect(activity).not.toContainEqual(stopped(inDm));

		jest.advanceTimersByTime(1);
		expect(activity.at(-1)).toEqual(stopped(inDm));
		expect(resolve).toHaveBeenCalledTimes(1);

		const count = activity.length;
		jest.advanceTimersByTime(60_000);
		expect(activity).toHaveLength(count);
	});

	it('clears 30 seconds after the chat state arrives, however long its place takes to resolve (R3)', async () => {
		const { activity, receive } = setup();
		const place = deferredPlace();

		const shown = receive(BOB, 'composing', 'dm', place.resolve);
		jest.advanceTimersByTime(2_000);
		place.settle(inDm);
		await shown;
		expect(activity).toEqual([typing(inDm)]);

		jest.advanceTimersByTime(27_999);
		expect(activity).not.toContainEqual(stopped(inDm));
		jest.advanceTimersByTime(1);
		expect(activity.at(-1)).toEqual(stopped(inDm));
	});

	it('shows nothing when its place resolves 30 seconds or more after the chat state arrived (R3)', async () => {
		const { activity, receive } = setup();
		const place = deferredPlace();

		const shown = receive(BOB, 'composing', 'dm', place.resolve);
		jest.advanceTimersByTime(30_000);
		place.settle(inDm);
		await shown;
		jest.advanceTimersByTime(60_000);

		expect(activity).toEqual([]);
	});

	it.each<ChatState | undefined>(['active', 'paused', 'inactive', 'gone', undefined])(
		'clears on any other chat state or a message without one (R3): %s',
		async (chatState) => {
			const { activity, receive } = setup();

			await receive(BOB, 'composing', 'dm', async () => inDm);
			await receive(BOB, chatState, 'dm', async () => inDm);

			expect(activity).toEqual([typing(inDm), stopped(inDm)]);
			jest.advanceTimersByTime(60_000);
			expect(activity).toHaveLength(2);
		},
	);

	it('follows the chat state received last when an earlier one is still being resolved (R3)', async () => {
		const { activity, receive } = setup();
		const place = deferredPlace();

		const shown = receive(BOB, 'composing', 'dm', place.resolve);
		await receive(BOB, 'paused', 'dm', async () => inDm);
		place.settle(inDm);
		await shown;

		expect(activity).toEqual([]);
	});

	it('shows nothing when the sender has nowhere to be shown (R5)', async () => {
		const { activity, receive } = setup();

		await receive(BOB, 'composing', 'dm', async () => undefined);
		await receive(BOB, 'active', 'dm', async () => inDm);

		expect(activity).toEqual([]);
	});

	it('shows a later chat state after one whose place could not be resolved (R10)', async () => {
		const { activity, receive } = setup();
		const failing = async (): Promise<TypingIndicatorPlace> => {
			throw new Error('unreachable database');
		};

		await expect(receive(ALLY, 'composing', 'remote-muc', failing)).rejects.toThrow('unreachable database');
		await receive(ALLY, 'composing', 'remote-muc', async () => inRemote);

		expect(activity).toEqual([typing(inRemote)]);
	});

	it.each<ChatStateConversation>(['host-muc', 'remote-muc'])(
		"leaves a room occupant's indicator as it is on gone (R9): %s",
		async (conversation) => {
			const { activity, receive } = setup();
			const place = conversation === 'host-muc' ? inHosted : inRemote;
			const key = conversation === 'host-muc' ? DAVE : ALLY;

			await receive(key, 'composing', conversation, async () => place);
			await receive(key, 'gone', conversation, async () => place);
			jest.advanceTimersByTime(5_000);
			expect(activity).toEqual([typing(place), typing(place)]);

			await receive(key, 'inactive', conversation, async () => place);
			expect(activity.at(-1)).toEqual(stopped(place));
		},
	);

	it('restarts the 30 seconds on every new chat state in a hosted room (R9)', async () => {
		const { activity, receive } = setup();

		await receive(DAVE, 'composing', 'host-muc', async () => inHosted);
		jest.advanceTimersByTime(20_000);
		await receive(DAVE, 'composing', 'host-muc', async () => inHosted);
		jest.advanceTimersByTime(29_999);

		expect(activity).not.toContainEqual(stopped(inHosted));
		jest.advanceTimersByTime(1);
		expect(activity.at(-1)).toEqual(stopped(inHosted));
	});

	it('follows the latest copy from any session, and a copy of the state shown changes nothing (R10)', async () => {
		const { activity, receive } = setup();
		const resolve = jest.fn(async () => inRemote);

		// Two sessions' copies arrive while the first is still being resolved
		await Promise.all([receive(ALLY, 'composing', 'remote-muc', resolve), receive(ALLY, 'composing', 'remote-muc', resolve)]);
		expect(resolve).toHaveBeenCalledTimes(1);
		expect(activity).toEqual([typing(inRemote)]);

		// A copy arriving later does not keep the indicator up
		jest.advanceTimersByTime(20_000);
		await receive(ALLY, 'composing', 'remote-muc', resolve);
		jest.advanceTimersByTime(10_000);
		expect(activity.at(-1)).toEqual(stopped(inRemote));

		// The copy received last wins, from whichever session
		await receive(ALLY, 'composing', 'remote-muc', resolve);
		await receive(ALLY, 'paused', 'remote-muc', resolve);
		await receive(ALLY, 'paused', 'remote-muc', resolve);
		await receive(ALLY, 'composing', 'remote-muc', resolve);
		expect(activity.slice(-3)).toEqual([typing(inRemote), stopped(inRemote), typing(inRemote)]);
	});

	it('clears under the name it was shown with (R10)', async () => {
		const { activity, receive } = setup();
		const renamed: TypingIndicatorPlace = { roomId: 'remote', name: 'Ally the second' };
		const resolve = jest.fn<Promise<TypingIndicatorPlace>, []>().mockResolvedValueOnce(inRemote).mockResolvedValue(renamed);

		await receive(ALLY, 'composing', 'remote-muc', resolve);
		// Their first message, which creates their record, arrives while they still type
		await receive(ALLY, 'composing', 'remote-muc', resolve);
		await receive(ALLY, undefined, 'remote-muc', resolve);

		expect(activity).toEqual([typing(inRemote), stopped(inRemote)]);
	});

	it('clears every indicator at once and cancels its timers (R19)', async () => {
		const { indicators, activity, receive } = setup();
		const place = deferredPlace();

		await receive(BOB, 'composing', 'dm', async () => inDm);
		await receive(DAVE, 'composing', 'host-muc', async () => inHosted);
		const pending = receive(ALLY, 'composing', 'remote-muc', place.resolve);

		indicators.clearAll();
		expect(activity.slice(-2)).toEqual([stopped(inDm), stopped(inHosted)]);
		expect(jest.getTimerCount()).toBe(0);

		place.settle(inRemote);
		await pending;
		const count = activity.length;
		jest.advanceTimersByTime(60_000);
		expect(activity).toHaveLength(count);
		expect(activity).not.toContainEqual(typing(inRemote));
	});

	it('clears every indicator in one room at once, leaving the other rooms (R9)', async () => {
		const { indicators, activity, receive } = setup();
		const place = deferredPlace();
		const CAROL: TypingIndicatorKey = { room: DAVE.room, user: 'carol@b.example' };
		const inHostedForCarol: TypingIndicatorPlace = { roomId: 'hosted', name: 'carol' };

		await receive(BOB, 'composing', 'dm', async () => inDm);
		await receive(DAVE, 'composing', 'host-muc', async () => inHosted);
		const pending = receive(CAROL, 'composing', 'host-muc', place.resolve);

		indicators.clearRoom(DAVE.room);
		place.settle(inHostedForCarol);
		await pending;

		expect(activity).toEqual([typing(inDm), typing(inHosted), stopped(inHosted)]);
		jest.advanceTimersByTime(5_000);
		expect(activity.at(-1)).toEqual(typing(inDm));
	});

	it('clears one user at once, leaving the others (R3, R9)', async () => {
		const { indicators, activity, receive } = setup();

		await receive(BOB, 'composing', 'dm', async () => inDm);
		await receive(DAVE, 'composing', 'host-muc', async () => inHosted);
		indicators.clear(BOB);
		indicators.clear(BOB);

		expect(activity).toEqual([typing(inDm), typing(inHosted), stopped(inDm)]);
		jest.advanceTimersByTime(5_000);
		expect(activity.at(-1)).toEqual(typing(inHosted));
	});
});

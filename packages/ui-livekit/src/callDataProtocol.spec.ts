import type { ActiveReaction, InkShape } from '@rocket.chat/ui-conference/window';

import {
	REACTION_TTL_MS,
	applyHand,
	applyInk,
	createReaction,
	dropHand,
	dropInk,
	encodeMessage,
	isHandNews,
	orderRaisedHands,
	parseMessage,
	sweepReactions,
} from './callDataProtocol.js';

const raw = (text: string) => new TextEncoder().encode(text);

describe('parseMessage', () => {
	it('reads back what encodeMessage wrote', () => {
		expect(parseMessage(encodeMessage({ type: 'hand', raised: true, raisedAt: 5 }))).toEqual({
			type: 'hand',
			raised: true,
			raisedAt: 5,
			rebroadcast: false,
		});
		expect(parseMessage(encodeMessage({ type: 'reaction', emoji: '🎉', reactionId: 'r1' }))).toEqual({
			type: 'reaction',
			emoji: '🎉',
			reactionId: 'r1',
		});
		expect(parseMessage(encodeMessage({ type: 'mute', target: 'ada' }))).toEqual({ type: 'mute', target: 'ada' });
	});

	it('reads back what a sharer did to their drawing', () => {
		const shape: InkShape = {
			id: 's1',
			tool: 'pen',
			color: 'red',
			points: [
				[0.1, 0.2],
				[0.3, 0.4],
			],
		};

		expect(parseMessage(encodeMessage({ type: 'ink', op: 'draw', shape }))).toEqual({ type: 'ink', op: 'draw', shape });
		expect(parseMessage(encodeMessage({ type: 'ink', op: 'erase', id: 's1' }))).toEqual({ type: 'ink', op: 'erase', id: 's1' });
		expect(parseMessage(encodeMessage({ type: 'ink', op: 'clear' }))).toEqual({ type: 'ink', op: 'clear' });
	});

	it('drops ink it cannot draw or act on', () => {
		expect(parseMessage(raw('{"type":"ink"}'))).toBeNull();
		expect(parseMessage(raw('{"type":"ink","op":"erase"}'))).toBeNull();
		expect(parseMessage(raw('{"type":"ink","op":"draw","shape":{"id":"s1","tool":"sticker","color":"red","points":[[0,0]]}}'))).toBeNull();
	});

	// Other clients, older or newer, share the channel: whatever this one cannot act on is dropped, not thrown on.
	it('drops anything it does not understand', () => {
		expect(parseMessage(raw('not json'))).toBeNull();
		expect(parseMessage(raw('null'))).toBeNull();
		expect(parseMessage(raw('{"type":"poll"}'))).toBeNull();
		expect(parseMessage(raw('{"type":"reaction"}'))).toBeNull();
	});

	it('reads a hand without `raised` as a hand going down', () => {
		expect(parseMessage(raw('{"type":"hand"}'))).toMatchObject({ raised: false });
	});

	it('takes only a literal `true` as a flag being set', () => {
		expect(parseMessage(raw('{"type":"hand","raised":"false","rebroadcast":1}'))).toMatchObject({ raised: false, rebroadcast: false });
	});
});

describe('isHandNews', () => {
	it('announces a hand only on the way up, first time, and not when it is only being repeated', () => {
		expect(isHandNews({ type: 'hand', raised: true }, false)).toBe(true);
		expect(isHandNews({ type: 'hand', raised: true }, true)).toBe(false);
		expect(isHandNews({ type: 'hand', raised: true, rebroadcast: true }, false)).toBe(false);
		expect(isHandNews({ type: 'hand', raised: false }, false)).toBe(false);
	});
});

describe('hands', () => {
	it('records a raise at the time the raiser gave, or now where they gave none, and a lowering as 0', () => {
		expect(applyHand({}, 'ada', { type: 'hand', raised: true, raisedAt: 5 }, 99)).toEqual({ ada: 5 });
		expect(applyHand({}, 'ada', { type: 'hand', raised: true }, 99)).toEqual({ ada: 99 });
		expect(applyHand({ ada: 5 }, 'ada', { type: 'hand', raised: false }, 99)).toEqual({ ada: 0 });
	});

	it('queues raised hands oldest first and leaves out lowered ones', () => {
		expect(orderRaisedHands({ bob: 20, ada: 10, carol: 0 })).toEqual([
			{ id: 'ada', raisedAt: 10 },
			{ id: 'bob', raisedAt: 20 },
		]);
	});

	it('drops someone who left, and keeps the same map when they were never in it', () => {
		const hands = { ada: 10 };
		expect(dropHand({ ada: 10, bob: 20 }, 'bob')).toEqual({ ada: 10 });
		expect(dropHand(hands, 'bob')).toBe(hands);
	});
});

describe('reactions', () => {
	it('keeps a reaction on screen for its time to live', () => {
		expect(createReaction('ada', '👍', 1000, 'r1')).toEqual({
			id: 'r1',
			participantId: 'ada',
			emoji: '👍',
			sentAt: 1000,
			expiresAt: 1000 + REACTION_TTL_MS,
		});
		expect(createReaction('ada', '👍', 1000).id).toMatch(/^ada-1000-/);
	});

	it('sweeps out expired reactions, and returns the same array when there were none', () => {
		const live: ActiveReaction = createReaction('ada', '👍', 1000, 'live');
		const old: ActiveReaction = createReaction('bob', '👍', 0, 'old');
		expect(sweepReactions([old, live], REACTION_TTL_MS + 1)).toEqual([live]);

		const reactions = [live];
		expect(sweepReactions(reactions, 1000)).toBe(reactions);
	});
});

describe('ink', () => {
	const line: InkShape = {
		id: 'line',
		tool: 'line',
		color: 'red',
		points: [
			[0, 0],
			[0.5, 0.5],
		],
	};
	const longer: InkShape = {
		...line,
		points: [
			[0, 0],
			[1, 1],
		],
	};
	const circle: InkShape = {
		id: 'circle',
		tool: 'circle',
		color: 'blue',
		points: [
			[0, 0],
			[1, 1],
		],
	};

	it('files each drawing under whoever drew it', () => {
		const ink = applyInk(applyInk({}, 'ada', { type: 'ink', op: 'draw', shape: line }), 'bob', { type: 'ink', op: 'draw', shape: circle });

		expect(ink).toEqual({ ada: [line], bob: [circle] });
	});

	// A shape still being drawn arrives again and again as it grows.
	it('replaces a shape drawn again under the same id', () => {
		const ink = applyInk({ ada: [line, circle] }, 'ada', { type: 'ink', op: 'draw', shape: longer });

		expect(ink).toEqual({ ada: [longer, circle] });
	});

	it('erases one shape and leaves the rest', () => {
		expect(applyInk({ ada: [line, circle] }, 'ada', { type: 'ink', op: 'erase', id: 'line' })).toEqual({ ada: [circle] });
	});

	it('touches nobody else when a sharer clears their drawing', () => {
		expect(applyInk({ ada: [line], bob: [circle] }, 'ada', { type: 'ink', op: 'clear' })).toEqual({ bob: [circle] });
	});

	it('drops the drawing of someone who stopped sharing', () => {
		const ink = { ada: [line] };

		expect(dropInk(ink, 'ada')).toEqual({});
		expect(dropInk(ink, 'bob')).toBe(ink);
	});
});

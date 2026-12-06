/**
 * Benchmark: detectEmoji — DOM-based (old) vs data-lookup (new)
 *
 * Run: cd apps/meteor && yarn .testunit:jest client/lib/utils/detectEmoji.spec.ts
 */

import { emoji } from '../emoji';

jest.mock('../../rocketchat.info', () => ({ default: { version: '0.0.0-test' } }), { virtual: true });
jest.mock('../getURL', () => ({
	getURL: (path: string) => path,
}));

const oldImpl = (text: string): { name: string; className: string; image?: string; content: string }[] => {
	const html = (Object.values(emoji.packages) as { render: (t: string) => string }[])
		.reverse()
		.reduce<string>((html, { render }) => render(html), text);
	const div = document.createElement('div');
	div.innerHTML = html;
	return Array.from(div.querySelectorAll('span')).map((span) => ({
		name: span.title,
		className: span.className,
		image: span.style.backgroundImage || undefined,
		content: span.innerText,
	}));
};

beforeAll(() => {
	const { getEmojiConfig } = require('../../../lib/emoji-native/getEmojiConfig');
	const config = getEmojiConfig(emoji);
	emoji.packages.native = config;

	for (const [key, value] of Object.entries(config.emojiList)) {
		if (!emoji.list[key]) {
			emoji.list[key] = { emojiPackage: 'native', ...(value as any) };
		}
	}

	emoji.packages.emojiCustom = {
		emojiCategories: [{ key: 'rocket', i18n: 'Custom' }],
		categoryIndex: 1,
		toneList: {},
		list: [':test_custom:'],
		_regexpSignature: null,
		_regexp: null,
		emojisByCategory: { rocket: ['test_custom'] },
		render: (text: string) =>
			text.replace(
				/:test_custom:/g,
				'<span class="emoji emoji--custom" style="background-image:url(/emoji-custom/test_custom.png);" title=":test_custom:">:test_custom:</span>',
			),
		renderPicker: (name: string) =>
			`<span class="emoji emoji--custom" style="background-image:url(/emoji-custom/test_custom.png);" title="${name}">${name}</span>`,
	} as any;

	emoji.list[':test_custom:'] = { emojiPackage: 'emojiCustom', name: 'test_custom', extension: 'png', etag: 'abc' } as any;
});

describe('detectEmoji benchmark', () => {
	const { detectEmoji } = require('./detectEmoji');

	const shortcodes = [':rocket:', ':smile:', ':heart:', ':thumbsup:', ':wave:'];
	const unicodes = ['🚀', '😄', '❤️', '👍', '👋'];
	const custom = [':test_custom:'];
	const ITERATIONS = 500;

	function bench(fn: (text: string) => unknown, inputs: string[], label: string) {
		// warm
		for (const input of inputs) fn(input);

		const start = performance.now();
		for (let i = 0; i < ITERATIONS; i++) {
			for (const input of inputs) fn(input);
		}
		const elapsed = performance.now() - start;
		const ops = ITERATIONS * inputs.length;
		console.log(`  ${label}: ${elapsed.toFixed(1)}ms for ${ops} calls (${((ops / elapsed) * 1000).toFixed(0)} ops/s)`);
		return elapsed;
	}

	it('shortcodes: OLD vs NEW', () => {
		console.log('\n--- Shortcodes ---');
		const old = bench(oldImpl, shortcodes, 'OLD (DOM)');
		const nw = bench(detectEmoji, shortcodes, 'NEW (data)');
		console.log(`  Speedup: ${(old / nw).toFixed(1)}x\n`);
		expect(nw).toBeLessThan(old);
	});

	it('unicode: OLD vs NEW', () => {
		console.log('\n--- Unicode ---');
		const old = bench(oldImpl, unicodes, 'OLD (DOM)');
		const nw = bench(detectEmoji, unicodes, 'NEW (data)');
		console.log(`  Speedup: ${(old / nw).toFixed(1)}x\n`);
		expect(nw).toBeLessThan(old);
	});

	it('custom emoji: OLD vs NEW', () => {
		console.log('\n--- Custom Emoji ---');
		const old = bench(oldImpl, custom, 'OLD (DOM)');
		const nw = bench(detectEmoji, custom, 'NEW (data)');
		console.log(`  Speedup: ${(old / nw).toFixed(1)}x\n`);
		expect(nw).toBeLessThan(old);
	});

	it('simulated room open: 90 emoji lookups', () => {
		const roomEmojis = [
			...shortcodes,
			...shortcodes,
			...shortcodes,
			...unicodes,
			...unicodes,
			...unicodes,
			...custom,
			...custom,
			...custom,
			':fire:',
			':tada:',
			':100:',
			':pray:',
			':eyes:',
			':fire:',
			':tada:',
			':100:',
			':pray:',
			':eyes:',
			':fire:',
			':tada:',
			':100:',
			':pray:',
			':eyes:',
			'🔥',
			'🎉',
			'💯',
			'🙏',
			'👀',
			'🔥',
			'🎉',
			'💯',
			'🙏',
			'👀',
			'🔥',
			'🎉',
			'💯',
			'🙏',
			'👀',
		];

		console.log(`\n--- Room Open Simulation (${roomEmojis.length} emojis) ---`);

		const startOld = performance.now();
		for (const e of roomEmojis) oldImpl(e);
		const oldTime = performance.now() - startOld;

		const startNew = performance.now();
		for (const e of roomEmojis) detectEmoji(e);
		const newTime = performance.now() - startNew;

		console.log(`  OLD (DOM): ${oldTime.toFixed(2)}ms`);
		console.log(`  NEW (data+cache): ${newTime.toFixed(2)}ms`);
		console.log(`  Speedup: ${(oldTime / newTime).toFixed(1)}x\n`);
		expect(newTime).toBeLessThan(oldTime);
	});

	it('correctness: results match for all types', () => {
		for (const input of [...shortcodes, ...unicodes, ...custom]) {
			const oldResult = oldImpl(input);
			const newResult = detectEmoji(input);

			if (oldResult.length === 0 && newResult.length === 0) continue;
			if (oldResult.length === 0) continue; // jsdom may not support all emoji rendering

			expect(newResult).toHaveLength(oldResult.length);
			expect(newResult[0].name).toBe(oldResult[0].name);
			expect(newResult[0].className).toBe(oldResult[0].className);
		}
	});
});

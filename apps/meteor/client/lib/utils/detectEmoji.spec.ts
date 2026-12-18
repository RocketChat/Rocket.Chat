import { emoji } from '../emoji';
import { detectEmoji } from './detectEmoji';

const flushUpdate = async () => {
	emoji.dispatchUpdate();
	await Promise.resolve();
};

describe('detectEmoji', () => {
	const render = jest.fn((text: string) => text.replace(':smile:', '<span title=":smile:" class="emoji">smile</span>'));

	beforeEach(() => {
		render.mockClear();
		emoji.packages.test = { render } as unknown as (typeof emoji.packages)[string];
	});

	afterEach(async () => {
		delete emoji.packages.test;
		await flushUpdate();
	});

	it('detects the emoji in the text', () => {
		expect(detectEmoji(':smile:')).toEqual([expect.objectContaining({ name: ':smile:', className: 'emoji' })]);
	});

	it('reuses the result for the same text', () => {
		const first = detectEmoji(':smile:');
		const second = detectEmoji(':smile:');

		expect(second).toBe(first);
		expect(render).toHaveBeenCalledTimes(1);
	});

	it('does not keep a miss once the emoji packages change', async () => {
		expect(detectEmoji(':custom:')).toEqual([]);

		render.mockImplementation((text: string) => text.replace(':custom:', '<span title=":custom:" class="emoji">custom</span>'));
		await flushUpdate();

		expect(detectEmoji(':custom:')).toEqual([expect.objectContaining({ name: ':custom:' })]);
	});

	it('drops cached results as soon as an update is dispatched, before listeners run', () => {
		expect(detectEmoji(':other:')).toEqual([]);

		render.mockImplementation((text: string) => text.replace(':other:', '<span title=":other:" class="emoji">other</span>'));
		emoji.dispatchUpdate();

		expect(detectEmoji(':other:')).toEqual([expect.objectContaining({ name: ':other:' })]);
	});
});

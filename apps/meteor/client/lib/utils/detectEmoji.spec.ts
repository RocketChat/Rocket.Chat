import { detectEmoji } from './detectEmoji';
import { emoji } from '../emoji';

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
});

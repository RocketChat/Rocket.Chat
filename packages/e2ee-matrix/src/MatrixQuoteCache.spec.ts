import type { MatrixMessage } from './MatrixFailures.js';
import {
	clearMatrixQuotes,
	deleteMatrixQuote,
	getMatrixQuote,
	refreshMatrixQuotes,
	startMatrixQuoteCache,
	subscribeMatrixQuote,
} from './MatrixQuoteCache.js';

const original = (rid: string, eventId: string): MatrixMessage => ({
	_id: `mid-${eventId}`,
	rid,
	ts: new Date(0),
	_updatedAt: new Date(0),
	u: { _id: 'alice', username: 'alice' },
	msg: '',
	t: 'e2e',
	e2e: 'pending',
	federation: { eventId, sender: '@alice:rc1' },
	content: { algorithm: 'm.megolm.v1.aes-sha2', session_id: 'session', ciphertext: 'encrypted' },
});
const decrypt = async (item: MatrixMessage): Promise<MatrixMessage> => ({
	...item,
	e2e: 'done',
	msg: `${item.rid}/${item._id}`,
	matrixText: true,
});
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
let cache: ReturnType<typeof startMatrixQuoteCache>;
afterEach(() => cache?.close());

it('bounds concurrent event reads, shares work, skips unmounted requests and keeps rooms isolated', async () => {
	const releases: (() => void)[] = [];
	let busy = 0;
	let peak = 0;
	const load = jest.fn(async (rid: string, id: string) => {
		peak = Math.max(peak, ++busy);
		await new Promise<void>((resolve) => releases.push(resolve));
		busy--;
		return original(rid, id);
	});
	cache = startMatrixQuoteCache(load, decrypt, jest.fn());
	const first = jest.fn();
	const second = jest.fn();
	subscribeMatrixQuote('one', '$a', first);
	subscribeMatrixQuote('one', '$a', second);
	subscribeMatrixQuote('two', '$a', jest.fn());
	for (let i = 0; i < 10; ++i) subscribeMatrixQuote('one', `$${i}`, jest.fn());
	subscribeMatrixQuote('one', '$discard', jest.fn())();
	await tick();
	while (releases.length) {
		for (const release of releases.splice(0)) release();
		await tick();
	}
	expect(peak).toBeLessThanOrEqual(4);
	expect(load).toHaveBeenCalledTimes(12);
	expect(first).toHaveBeenCalled();
	expect(second).toHaveBeenCalled();
	expect(getMatrixQuote('one', '$a')?.msg).toBe('one/mid-$a');
	expect(getMatrixQuote('two', '$a')?.msg).toBe('two/mid-$a');
	clearMatrixQuotes('one');
	expect(getMatrixQuote('one', '$a')).toBeUndefined();
	expect(getMatrixQuote('two', '$a')?.msg).toBe('two/mid-$a');
});

it('does not resurrect a message deleted while the server response was in flight or after it was decrypted', async () => {
	let release!: () => void;
	const wait = new Promise<void>((resolve) => {
		release = resolve;
	});
	cache = startMatrixQuoteCache(
		async (rid, id) => {
			await wait;
			return original(rid, id);
		},
		decrypt,
		jest.fn(),
	);
	subscribeMatrixQuote('one', '$a', jest.fn());
	subscribeMatrixQuote('one', '$b', jest.fn());
	await tick();
	deleteMatrixQuote('one', 'mid-$a');
	release();
	await tick();
	expect(getMatrixQuote('one', '$a')).toBeUndefined();
	expect(getMatrixQuote('one', '$b')?.msg).toBe('one/mid-$b');
	deleteMatrixQuote('one', 'mid-$b');
	expect(getMatrixQuote('one', '$b')).toBeUndefined();
});

it('rechecks on reconnect but never republishes a response after the room is closed', async () => {
	let release!: () => void;
	const wait = new Promise<void>((resolve) => {
		release = resolve;
	});
	const load = jest.fn(async (rid: string, id: string) => {
		await wait;
		return original(rid, id);
	});
	load.mockRejectedValueOnce(new Error('offline'));
	cache = startMatrixQuoteCache(load, decrypt, jest.fn());
	subscribeMatrixQuote('one', '$a', jest.fn());
	await tick();
	expect(getMatrixQuote('one', '$a')).toBeUndefined();
	refreshMatrixQuotes('one');
	await tick();
	expect(load).toHaveBeenCalledTimes(2);
	clearMatrixQuotes('one');
	release();
	await tick();
	expect(getMatrixQuote('one', '$a')).toBeUndefined();
});
